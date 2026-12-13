'use client'

import { create } from 'zustand'
import { useCallback } from 'react'
import { destinationForDate, type Scope } from '../budget'
import { fallbackTable, formatMoney, rateToHome, roundMoney } from '../currencies'
import { setDateLocale, todayISO } from '../dates'
import { API_BASE, asset } from '../config'
import { translate } from '../i18n'
import { buildSeed } from '../seed'
import type { Destination, Expense, RatesTable, RecordKind, Settlement, SyncRecord, SyncResponse, Trip } from '../types'
import { ackOutbox, clearData, getAllRecords, getMeta, getOutbox, getRecords, putRecords, setMeta } from './db'

/** User preference; 'system' follows the phone's light/dark setting. */
export type Theme = 'system' | 'dark' | 'light'

export const THEME_COLORS = { light: '#EEF4F5', dark: '#031716' } as const

/** Applies the resolved theme to <html> and the browser chrome colour. */
export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute('media') ?? ''
    const color = theme === 'system'
      ? (media.includes('dark') ? THEME_COLORS.dark : THEME_COLORS.light)
      : (dark ? THEME_COLORS.dark : THEME_COLORS.light)
    m.setAttribute('content', color)
  })
}
export type Lang = 'en' | 'he'
export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline' | 'disabled'

export interface Toast {
  id: number
  message: string
  tone?: 'success' | 'info' | 'error'
  action?: { label: string; run: () => void }
}

export interface SheetState {
  open: boolean
  expenseId?: string
  prefill?: Partial<Expense>
}

interface SyncInfo {
  token: string | null
  cursor: number
  pending: number
  status: SyncStatus
  lastSyncAt: number | null
  error?: string
}

interface AppState {
  ready: boolean
  trip: Trip
  destinations: Destination[]
  expenses: Expense[]
  settlements: Settlement[]
  rates: RatesTable
  scope: Scope
  theme: Theme
  lang: Lang
  online: boolean
  sync: SyncInfo
  toast: Toast | null
  sheet: SheetState

  init: () => Promise<void>
  saveExpense: (e: Expense) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
  saveDestination: (d: Destination) => Promise<void>
  deleteDestination: (id: string) => Promise<void>
  saveTrip: (patch: Partial<Trip>) => Promise<void>
  addSettlement: (s: Settlement) => Promise<void>
  deleteSettlement: (id: string) => Promise<void>
  replaceAll: (data: { trip: Trip; destinations: Destination[]; expenses: Expense[]; settlements: Settlement[] }) => Promise<void>
  resetToDemo: () => Promise<void>
  startEmptyTrip: () => Promise<void>
  changeHomeCurrency: (home: Trip['homeCurrency']) => Promise<void>
  convert: (amount: number, currency: string) => { homeAmount: number; rate: number; source: Expense['rateSource'] }
  refreshRates: () => Promise<void>
  setRateOverride: (currency: string, unitsPerUsd: number | null) => Promise<void>
  syncNow: () => Promise<void>
  setToken: (token: string | null) => Promise<void>
  setScope: (scope: Scope) => void
  setTheme: (theme: Theme) => void
  setLang: (lang: Lang) => void
  setOnline: (online: boolean) => void
  showToast: (message: string, tone?: Toast['tone'], action?: Toast['action']) => void
  openSheet: (opts?: Omit<SheetState, 'open'>) => void
  closeSheet: () => void
}

const EMPTY_TRIP: Trip = {
  id: 'trip', name: 'הטיול הגדול', startDate: todayISO(), endDate: todayISO(), homeCurrency: 'ILS',
  totalBudget: 0, people: [{ id: 'p_me', name: 'Me', color: '#10B981' }], meId: 'p_me', rateOverrides: {}, updatedAt: 0,
}

const records = new Map<string, SyncRecord>()

const toRecord = (kind: RecordKind, data: Trip | Destination | Expense | Settlement): SyncRecord => ({
  id: data.id, kind, updatedAt: data.updatedAt, deleted: 'deleted' in data ? data.deleted : undefined, data,
})

function derive() {
  const trip = (records.get('trip')?.data as Trip | undefined) ?? EMPTY_TRIP
  const destinations: Destination[] = []
  const expenses: Expense[] = []
  const settlements: Settlement[] = []
  for (const r of records.values()) {
    if (r.deleted) continue
    if (r.kind === 'destination') destinations.push(r.data as Destination)
    else if (r.kind === 'expense') expenses.push(r.data as Expense)
    else if (r.kind === 'settlement') settlements.push(r.data as Settlement)
  }
  destinations.sort((a, b) => a.startDate.localeCompare(b.startDate))
  expenses.sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')) || b.createdAt - a.createdAt)
  settlements.sort((a, b) => b.date.localeCompare(a.date))
  return { trip, destinations, expenses, settlements }
}

let syncTimer: ReturnType<typeof setTimeout> | undefined
let syncing: Promise<void> | null = null
let initPromise: Promise<void> | null = null
let toastId = 0

/** System notification for webhook expenses that arrive while the app is in the background. */
function notify(title: string, body: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  const opts = { body, icon: asset('/icons/icon-192.png'), badge: asset('/icons/icon-192.png'), tag: 'nomadpay-applepay' }
  void navigator.serviceWorker?.getRegistration()
    .then((reg) => {
      if (reg) return reg.showNotification(title, opts)
      new Notification(title, opts)
    })
    .catch(() => undefined)
}

export const useApp = create<AppState>((set, get) => {
  async function commit(recs: SyncRecord[]) {
    for (const r of recs) records.set(r.id, r)
    set(derive())
    await putRecords(recs, true)
    set((s) => ({ sync: { ...s.sync, pending: s.sync.pending + recs.length } }))
    scheduleSync()
  }

  function scheduleSync(delay = 1200) {
    clearTimeout(syncTimer)
    syncTimer = setTimeout(() => void get().syncNow(), delay)
  }

  async function applyRemote(changes: SyncRecord[]) {
    const accepted: SyncRecord[] = []
    const fresh: Expense[] = []
    for (const r of changes) {
      const local = records.get(r.id)
      if (local && local.updatedAt > r.updatedAt) continue
      if (local && local.updatedAt === r.updatedAt && !!local.deleted === !!r.deleted) continue
      if (!local && r.kind === 'expense' && !r.deleted && (r.data as Expense).source === 'apple_pay') fresh.push(r.data as Expense)
      accepted.push(r)
      records.set(r.id, r)
    }
    if (!accepted.length) return
    await putRecords(accepted, false)
    set(derive())

    // Webhook expenses created before the server knew the itinerary get matched to a destination here.
    const { destinations } = get()
    const repairs = accepted
      .filter((r) => r.kind === 'expense' && !r.deleted)
      .map((r) => r.data as Expense)
      .filter((e) => !e.destinationId || !destinations.some((d) => d.id === e.destinationId))
      .map((e) => ({ ...e, destinationId: destinationForDate(destinations, e.date)?.id ?? e.destinationId, updatedAt: Date.now() }))
      .filter((e) => e.destinationId)
    if (repairs.length) await commit(repairs.map((e) => toRecord('expense', e)))

    const { lang } = get()
    if (fresh.length === 1) {
      const e = fresh[0]
      const msg = translate(lang, 'Apple Pay · {title} logged', { title: e.title })
      get().showToast(msg, 'success')
      notify('NomadPay', `${msg} · ${formatMoney(e.amount, e.currency)}`)
    } else if (fresh.length > 1) {
      const msg = translate(lang, '{n} Apple Pay expenses synced', { n: fresh.length })
      get().showToast(msg, 'success')
      notify('NomadPay', msg)
    }
  }

  async function seedRecords() {
    const seed = buildSeed()
    return [
      toRecord('trip', seed.trip),
      ...seed.destinations.map((d) => toRecord('destination', d)),
      ...seed.expenses.map((e) => toRecord('expense', e)),
      ...seed.settlements.map((s) => toRecord('settlement', s)),
    ]
  }

  /** Replaces the whole dataset, tombstoning anything not in `next` so other devices drop it too. */
  async function replaceRecords(next: SyncRecord[]) {
    const now = Date.now()
    const keep = new Set(next.map((r) => r.id))
    const tombstones = [...records.values()]
      .filter((r) => !keep.has(r.id) && !r.deleted)
      .map((r) => ({ ...r, deleted: true, updatedAt: now, data: { ...r.data, deleted: true, updatedAt: now } as SyncRecord['data'] }))
    const stamped = next.map((r) => ({ ...r, updatedAt: now, data: { ...r.data, updatedAt: now } as SyncRecord['data'] }))
    await commit([...tombstones, ...stamped])
  }

  async function initialize() {
    const theme = (localStorage.getItem('np-theme') as Theme | null) ?? 'dark'
    const lang = (localStorage.getItem('np-lang') as Lang | null) ?? 'en'
    setDateLocale(lang)
    const scope = localStorage.getItem('np-scope') ?? 'trip'
    const [all, outbox, rates, token, cursor, lastSyncAt] = await Promise.all([
      getAllRecords(), getOutbox(), getMeta<RatesTable>('rates'), getMeta<string>('token'), getMeta<number>('cursor'), getMeta<number>('lastSyncAt'),
    ])
    for (const r of all) records.set(r.id, r)
    set({
      ...derive(),
      theme,
      lang,
      online: navigator.onLine,
      rates: rates ? { ...rates, source: 'cached' } : fallbackTable(),
      sync: { token: token ?? null, cursor: cursor ?? 0, pending: outbox.length, status: 'idle', lastSyncAt: lastSyncAt ?? null },
    })

    // One-time connect link: https://…/NomadPay/#connect=<token> (the hash never reaches any server).
    const connect = /[#&]connect=([^&]+)/.exec(window.location.hash)?.[1]
    if (connect) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      await get().setToken(decodeURIComponent(connect))
      get().showToast(translate(lang, 'Device connected – your trip is syncing'), 'success')
    } else if (!all.length) {
      // Empty device with a token: pull the real trip first; only fall back to the demo trip if the cloud is empty.
      if (get().sync.token && navigator.onLine) await get().syncNow()
      if (!records.size) await commit(await seedRecords())
    }

    const s = get()
    set({ scope: scope === 'trip' || s.destinations.some((d) => d.id === scope) ? scope : 'trip', ready: true })
    void get().refreshRates()
    void get().syncNow()
  }

  return {
    ready: false,
    trip: EMPTY_TRIP,
    destinations: [],
    expenses: [],
    settlements: [],
    rates: fallbackTable(),
    scope: 'trip',
    theme: 'dark',
    lang: 'en',
    online: true,
    sync: { token: null, cursor: 0, pending: 0, status: 'idle', lastSyncAt: null },
    toast: null,
    sheet: { open: false },

    init() {
      initPromise ??= initialize()
      return initPromise
    },

    async saveExpense(e) {
      await commit([toRecord('expense', { ...e, updatedAt: Date.now() })])
    },
    async deleteExpense(id) {
      const r = records.get(id)
      if (!r) return
      const now = Date.now()
      await commit([{ ...r, deleted: true, updatedAt: now, data: { ...(r.data as Expense), deleted: true, updatedAt: now } }])
    },
    async saveDestination(d) {
      await commit([toRecord('destination', { ...d, updatedAt: Date.now() })])
    },
    async deleteDestination(id) {
      const r = records.get(id)
      if (!r) return
      const now = Date.now()
      const orphaned = get().expenses.filter((e) => e.destinationId === id).map((e) => toRecord('expense', { ...e, destinationId: null, updatedAt: now }))
      await commit([{ ...r, deleted: true, updatedAt: now, data: { ...(r.data as Destination), deleted: true, updatedAt: now } }, ...orphaned])
      if (get().scope === id) get().setScope('trip')
    },
    async saveTrip(patch) {
      await commit([toRecord('trip', { ...get().trip, ...patch, id: 'trip', updatedAt: Date.now() })])
    },
    async addSettlement(s) {
      await commit([toRecord('settlement', { ...s, updatedAt: Date.now() })])
    },
    async deleteSettlement(id) {
      const r = records.get(id)
      if (!r) return
      const now = Date.now()
      await commit([{ ...r, deleted: true, updatedAt: now, data: { ...(r.data as Settlement), deleted: true, updatedAt: now } }])
    },
    async replaceAll(data) {
      await replaceRecords([
        toRecord('trip', data.trip),
        ...data.destinations.map((d) => toRecord('destination', d)),
        ...data.expenses.map((e) => toRecord('expense', e)),
        ...data.settlements.map((s) => toRecord('settlement', s)),
      ])
    },
    async resetToDemo() {
      await replaceRecords(await seedRecords())
      get().setScope('trip')
    },
    async startEmptyTrip() {
      const today = todayISO()
      const { trip } = get()
      await replaceRecords([toRecord('trip', { ...trip, startDate: today, endDate: today, totalBudget: 0, rateOverrides: {} })])
      get().setScope('trip')
    },
    async changeHomeCurrency(home) {
      const { trip, rates, destinations, expenses, settlements } = get()
      if (trip.homeCurrency === home) return
      const factor = rateToHome(trip.homeCurrency, home, rates, trip.rateOverrides).rate
      const now = Date.now()
      await commit([
        toRecord('trip', { ...trip, homeCurrency: home, totalBudget: Math.round(trip.totalBudget * factor), updatedAt: now }),
        ...destinations.map((d) => toRecord('destination', { ...d, budgetAmount: Math.round(d.budgetAmount * factor), updatedAt: now })),
        ...expenses.map((e) => toRecord('expense', { ...e, rate: e.rate * factor, homeAmount: roundMoney(e.homeAmount * factor), updatedAt: now })),
        ...settlements.map((s) => toRecord('settlement', { ...s, amount: roundMoney(s.amount * factor), updatedAt: now })),
      ])
    },

    convert(amount, currency) {
      const { trip, rates } = get()
      const { rate, source } = rateToHome(currency, trip.homeCurrency, rates, trip.rateOverrides)
      return { homeAmount: roundMoney(amount * rate), rate, source }
    },
    async refreshRates() {
      try {
        const res = await fetch(`${API_BASE}/rates`, { cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        const table = (await res.json()) as RatesTable
        if (table.source !== 'live') throw new Error('fallback')
        set({ rates: table })
        await setMeta('rates', table)
      } catch {
        /* keep cached/fallback rates */
      }
    },
    async setRateOverride(currency, unitsPerUsd) {
      const overrides = { ...get().trip.rateOverrides }
      if (unitsPerUsd && unitsPerUsd > 0) overrides[currency] = unitsPerUsd
      else delete overrides[currency]
      await get().saveTrip({ rateOverrides: overrides })
    },

    async syncNow() {
      if (syncing) return syncing
      const { token } = get().sync
      if (!token) {
        set((s) => ({ sync: { ...s.sync, status: 'disabled' } }))
        return
      }
      if (!navigator.onLine) {
        set((s) => ({ sync: { ...s.sync, status: 'offline' } }))
        return
      }
      syncing = (async () => {
        set((s) => ({ sync: { ...s.sync, status: 'syncing', error: undefined } }))
        try {
          const outbox = await getOutbox()
          const changes = await getRecords(outbox.map((o) => o.id))
          const res = await fetch(`${API_BASE}/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ since: get().sync.cursor, changes }),
          })
          if (res.status === 401) throw new Error('Token rejected by server')
          if (!res.ok) throw new Error(`Sync failed (${res.status})`)
          const json = (await res.json()) as SyncResponse
          await ackOutbox(outbox)
          await applyRemote(json.changes)
          const remaining = (await getOutbox()).length
          const now = Date.now()
          await Promise.all([setMeta('cursor', json.cursor), setMeta('lastSyncAt', now)])
          set((s) => ({ sync: { ...s.sync, cursor: json.cursor, pending: remaining, status: 'idle', lastSyncAt: now } }))
        } catch (err) {
          set((s) => ({ sync: { ...s.sync, status: navigator.onLine ? 'error' : 'offline', error: (err as Error).message } }))
        } finally {
          syncing = null
        }
      })()
      return syncing
    },
    async setToken(token) {
      const clean = token?.trim() || null
      const neverSynced = get().sync.lastSyncAt == null
      await setMeta('token', clean)
      // a new server may hold different data, so pull everything again
      await setMeta('cursor', 0)
      set((s) => ({ sync: { ...s.sync, token: clean, cursor: 0, status: clean ? 'idle' : 'disabled', error: undefined } }))
      if (!clean) return

      if (neverSynced) {
        // This device's data (usually the demo trip) was never uploaded. Pull the cloud first so it can't
        // overwrite the real trip; upload it only if the cloud turns out to be empty.
        const local = [...records.values()]
        records.clear()
        await clearData()
        set((s) => ({ ...derive(), sync: { ...s.sync, pending: 0 } }))
        await get().syncNow()
        if (get().sync.status === 'error' || get().sync.status === 'offline') {
          for (const r of local) records.set(r.id, r)
          await putRecords(local, false)
          set(derive())
        } else if (!records.size && local.length) {
          await commit(local)
        }
        return
      }

      const all = [...records.values()]
      await putRecords(all, true)
      set((s) => ({ sync: { ...s.sync, pending: all.length } }))
      void get().syncNow()
    },

    setScope(scope) {
      localStorage.setItem('np-scope', scope)
      set({ scope })
    },
    setTheme(theme) {
      localStorage.setItem('np-theme', theme)
      applyTheme(theme)
      set({ theme })
    },
    setLang(lang) {
      localStorage.setItem('np-lang', lang)
      document.documentElement.lang = lang
      document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'
      setDateLocale(lang)
      set({ lang })
    },
    setOnline(online) {
      set({ online })
      if (online) scheduleSync(300)
    },
    showToast(message, tone = 'info', action) {
      const id = ++toastId
      set({ toast: { id, message, tone, action } })
      setTimeout(() => { if (get().toast?.id === id) set({ toast: null }) }, action ? 5000 : 3200)
    },
    openSheet(opts = {}) {
      set({ sheet: { open: true, ...opts } })
    },
    closeSheet() {
      set({ sheet: { open: false } })
    },
  }
})

/** Translator bound to the current UI language: t('Left today'), t('Day {n} of {total}', { n, total }). */
export function useT() {
  const lang = useApp((s) => s.lang)
  return useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang])
}
