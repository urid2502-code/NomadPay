'use client'

import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useCallback } from 'react'
import { accentById, applyAccent, DEFAULT_ACCENT, type AccentId } from '../accents'
import { destinationForDate, type Scope } from '../budget'
import { fallbackTable, formatMoney, rateToHome, roundMoney } from '../currencies'
import { setDateLocale, todayISO } from '../dates'
import { API_BASE, asset, BASE_PATH } from '../config'
import { translate } from '../i18n'
import { mergeLocalIntoCloud } from '../mergeLocal'
import { buildSeed } from '../seed'
import type { Destination, Expense, RatesTable, RecordKind, Settlement, SyncRecord, SyncResponse, Trip } from '../types'
import { supabase, userOf, type AuthUser } from './auth'
import { ackOutbox, clearData, getAllRecords, getMeta, getOutbox, getRecords, putRecords, setMeta } from './db'

/** User preference; 'system' follows the phone's light/dark setting. */
export type Theme = 'system' | 'dark' | 'light'

// The header's own colour, so the status bar area above it matches instead of showing a grey band.
export const THEME_COLORS = { light: '#F2F2F4', dark: '#000000' } as const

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
  /** Signed-in Google account; null = local only. */
  user: AuthUser | null
  /** Personal key for iOS Shortcuts (Apple Pay / Lock Screen), issued by the server after sign-in. */
  hookToken: string | null
  cursor: number
  pending: number
  status: SyncStatus
  lastSyncAt: number | null
  error?: string
}

export interface Group {
  space: string
  tripName: string
  homeCurrency: Trip['homeCurrency']
  ownerId: string
  /** Our person id inside that trip. */
  meId: string
  people: { id: string; name: string; color: string; joined: boolean }[]
  expenses: Expense[]
  settlements: Settlement[]
}

interface AppState {
  ready: boolean
  trip: Trip
  destinations: Destination[]
  expenses: Expense[]
  settlements: Settlement[]
  /** Other people's trips this account joined by invite link (only the shared expenses that involve us). */
  groups: Group[]
  /** Invite code from a ?join= link waiting for the user to accept. */
  pendingJoin: string | null
  rates: RatesTable
  scope: Scope
  theme: Theme
  accent: AccentId
  lang: Lang
  online: boolean
  sync: SyncInfo
  toast: Toast | null
  sheet: SheetState

  init: () => Promise<void>
  saveExpense: (e: Expense) => Promise<void>
  /** Saves many expenses in one write (imports). */
  importExpenses: (list: Expense[]) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
  saveDestination: (d: Destination) => Promise<void>
  reorderDestinations: (ids: string[]) => Promise<void>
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
  signIn: () => Promise<void>
  /** Resolves false (and changes nothing) when unsent changes could not be backed up first. */
  signOut: () => Promise<boolean>
  loadGroups: () => Promise<void>
  /** With a person: the link opens the join screen with that name already picked. */
  createInviteLink: (personId?: string) => Promise<string | null>
  joinGroup: (personId?: string) => Promise<boolean>
  dismissJoin: () => void
  groupWrite: (space: string, records: SyncRecord[]) => Promise<boolean>
  leaveGroup: (space: string) => Promise<void>
  setScope: (scope: Scope) => void
  setTheme: (theme: Theme) => void
  setAccent: (accent: AccentId) => void
  setLang: (lang: Lang) => void
  setOnline: (online: boolean) => void
  showToast: (message: string, tone?: Toast['tone'], action?: Toast['action']) => void
  openSheet: (opts?: Omit<SheetState, 'open'>) => void
  closeSheet: () => void
  /** Trip or destination currently being edited from Home ('trip' or a destination id). */
  scopeEdit: string | null
  setScopeEdit: (id: string | null) => void
}

const EMPTY_TRIP: Trip = {
  id: 'trip', name: 'הטיול הגדול', startDate: todayISO(), endDate: todayISO(), homeCurrency: 'ILS',
  totalBudget: 0, people: [{ id: 'p_me', name: 'Me', color: '#10B981' }], meId: 'p_me', rateOverrides: {}, updatedAt: 0,
}

const records = new Map<string, SyncRecord>()

/** The old built-in demo trip is recognisable by its sample expenses (`seed_…` ids). */
const isDemoData = (recs: SyncRecord[]) => recs.some((r) => !r.deleted && r.id.startsWith('seed_'))

const toRecord = (kind: RecordKind, data: Trip | Destination | Expense | Settlement): SyncRecord => ({
  id: data.id, kind, updatedAt: data.updatedAt, deleted: 'deleted' in data ? data.deleted : undefined, data,
})

function derive() {
  const stored = (records.get('trip')?.data as Trip | undefined) ?? EMPTY_TRIP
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
  // Open-ended trip: budgets and pacing run until today (or the last leg's end if that is later).
  const trip = stored.openEnded
    ? { ...stored, endDate: [todayISO(), stored.startDate, ...destinations.map((d) => d.endDate)].sort().at(-1)! }
    : stored
  return { trip, destinations, expenses, settlements }
}

let syncTimer: ReturnType<typeof setTimeout> | undefined
let syncing: Promise<void> | null = null
let initPromise: Promise<void> | null = null
let toastId = 0
/** Account whose data this device currently holds (null = data never tied to an account). */
let adoptedUser: string | null = null

class AuthError extends Error {}

async function accessToken() {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new AuthError('Session expired – please sign in again')
  return token
}

async function postSync(since: number, changes: SyncRecord[]): Promise<SyncResponse> {
  const res = await fetch(`${API_BASE}/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify({ since, changes }),
  })
  if (res.status === 401) throw new AuthError('Session expired – please sign in again')
  if (!res.ok) throw new Error(`Sync failed (${res.status})`)
  return (await res.json()) as SyncResponse
}

/** Authenticated call to the Edge Function; returns the JSON body or throws with the server's message. */
async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`)
  return json
}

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

  /** A brand-new, empty trip (every new account and fresh device starts here). */
  function freshTrip(name?: string) {
    const today = todayISO()
    const people = name ? [{ ...EMPTY_TRIP.people[0], name }] : EMPTY_TRIP.people
    return [toRecord('trip', { ...EMPTY_TRIP, people, startDate: today, endDate: today, updatedAt: Date.now() })]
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

  /** First sync of an account on this device: pull the cloud trip before pushing anything, so demo/local data
   * can never overwrite it. Local data is uploaded only if the account is still empty. */
  async function adoptAccount(user: AuthUser) {
    const local = [...records.values()]
    const pendingIds = new Set((await getOutbox()).map((o) => o.id))
    const wasLegacySynced = adoptedUser === null && get().sync.lastSyncAt != null
    const sameDeviceData = adoptedUser === null
    const res = await postSync(0, [])
    const cloud = res.changes
    records.clear()
    await clearData()
    for (const r of cloud) records.set(r.id, r)
    await putRecords(cloud, false)
    adoptedUser = user.id
    const now = Date.now()
    await Promise.all([setMeta('userId', user.id), setMeta('cursor', res.cursor), setMeta('lastSyncAt', now)])
    set((s) => ({ ...derive(), sync: { ...s.sync, cursor: res.cursor, pending: 0, lastSyncAt: now } }))

    const cloudEmpty = !cloud.some((r) => !r.deleted)
    if (cloudEmpty) {
      // New account starts empty. Only what the user created on this device is uploaded, never demo data.
      const seedIds = new Set((await seedRecords()).map((r) => r.id))
      const liveLocal = sameDeviceData ? local.filter((r) => !r.deleted) : []
      const userMade = liveLocal.filter((r) => !seedIds.has(r.id))
      const localTrip = liveLocal.find((r) => r.kind === 'trip')
      if (liveLocal.length && !isDemoData(liveLocal)) await commit(liveLocal)
      else await commit(userMade.length && localTrip ? [localTrip, ...userMade] : freshTrip(user.name))
    } else if (sameDeviceData && !wasLegacySynced) {
      // Signed in on a phone that was used without an account: add its own expenses to the cloud trip
      // instead of dropping them. Demo data is never merged.
      const seedIds = new Set((await seedRecords()).map((r) => r.id))
      const liveLocal = local.filter((r) => !r.deleted)
      if (liveLocal.some((r) => r.kind === 'expense' && !seedIds.has(r.id))) {
        const { records: merged, added } = mergeLocalIntoCloud(liveLocal, cloud, (id) => seedIds.has(id))
        if (merged.length) await commit(merged)
        if (added) get().showToast(translate(get().lang, 'Added {n} expenses from this phone to your account', { n: added }), 'success')
      }
    } else if (wasLegacySynced) {
      // This device synced before accounts existed: keep its unsent edits.
      const unsent = local.filter((r) => pendingIds.has(r.id) && r.updatedAt > (records.get(r.id)?.updatedAt ?? -1))
      if (unsent.length) await commit(unsent)
    }
  }

  async function fetchMe() {
    try {
      const res = await fetch(`${API_BASE}/me`, { headers: { Authorization: `Bearer ${await accessToken()}` } })
      if (!res.ok) return
      const { hookToken } = (await res.json()) as { hookToken?: string }
      if (!hookToken) return
      await setMeta('hookToken', hookToken)
      set((s) => ({ sync: { ...s.sync, hookToken } }))
    } catch {
      /* retried on next launch */
    }
  }

  function onSignedIn(user: AuthUser) {
    void setMeta('user', user)
    set((s) => ({ sync: { ...s.sync, user, status: 'idle', error: undefined } }))
    void get().syncNow().then(() => {
      if (!get().sync.hookToken && adoptedUser === user.id) void fetchMe()
      void get().loadGroups()
    })
  }

  async function initialize() {
    // Ask the browser not to evict our IndexedDB under storage pressure (best effort; Safari decides itself).
    navigator.storage?.persist?.().catch(() => undefined)
    const theme = (localStorage.getItem('np-theme') as Theme | null) ?? 'dark'
    const accent = accentById(localStorage.getItem('np-accent')).id
    // English-only app: older installs may still have Hebrew saved, which is ignored.
    const lang: Lang = 'en'
    setDateLocale(lang)
    const scope = localStorage.getItem('np-scope') ?? 'trip'
    const [all, outbox, rates, cursor, lastSyncAt, userId, cachedUser, hookToken, cachedGroups] = await Promise.all([
      getAllRecords(), getOutbox(), getMeta<RatesTable>('rates'), getMeta<number>('cursor'), getMeta<number>('lastSyncAt'),
      getMeta<string>('userId'), getMeta<AuthUser>('user'), getMeta<string>('hookToken'), getMeta<Group[]>('groups'),
    ])
    for (const r of all) records.set(r.id, r)
    adoptedUser = userId ?? null

    // Finishes a Google sign-in redirect (?code=…) and restores the saved session.
    const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }))
    const url = new URL(window.location.href)
    const authError = url.searchParams.get('error_description')
    const joinCode = url.searchParams.get('join')
    // Survives the Google sign-in redirect, so the invite can be accepted right after signing in.
    if (joinCode) localStorage.setItem('np-join', joinCode)
    // A personal invite (…&as=<person id>) pre-picks that name on the join screen.
    if (joinCode) {
      const as = url.searchParams.get('as')
      if (as) localStorage.setItem('np-join-as', as)
      else localStorage.removeItem('np-join-as')
    }
    if (url.searchParams.has('code') || authError || joinCode) {
      for (const k of ['code', 'error', 'error_code', 'error_description', 'state', 'join', 'as']) url.searchParams.delete(k)
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
    // Offline, an expired session can't refresh yet; keep showing the account until we're back online.
    const user = userOf(data.session) ?? (!navigator.onLine && cachedUser && cachedUser.id === userId ? cachedUser : null)

    set({
      ...derive(),
      theme,
      accent,
      lang,
      online: navigator.onLine,
      groups: user && user.id === userId ? cachedGroups ?? [] : [],
      pendingJoin: localStorage.getItem('np-join'),
      rates: rates ? { ...rates, source: 'cached' } : fallbackTable(),
      sync: {
        user, hookToken: user && user.id === userId ? hookToken ?? null : null,
        cursor: cursor ?? 0, pending: outbox.length, status: user ? 'idle' : 'disabled', lastSyncAt: lastSyncAt ?? null,
      },
    })

    if (!all.length) {
      // Signed-in device without data: pull the real trip first; otherwise start with an empty trip.
      if (user && navigator.onLine) await get().syncNow()
      if (!records.size) await commit(freshTrip(user?.name))
    } else if (!user) {
      // Devices that still hold the old, untouched demo trip start fresh too (only when demo expenses are present:
      // a lone 'trip' record is the user's own empty trip).
      const seedIds = new Set((await seedRecords()).map((r) => r.id))
      if (isDemoData(all) && all.every((r) => seedIds.has(r.id))) {
        records.clear()
        await clearData()
        await commit(freshTrip())
      }
    }

    const s = get()
    set({ scope: scope === 'trip' || s.destinations.some((d) => d.id === scope) ? scope : 'trip', ready: true })
    if (authError) get().showToast(authError, 'error')

    supabase.auth.onAuthStateChange((event, session) => {
      const next = userOf(session)
      // Supabase warns against awaiting its own calls inside this callback.
      setTimeout(() => {
        if (next && next.id !== get().sync.user?.id) onSignedIn(next)
        else if (event === 'SIGNED_OUT' && get().sync.user) set((st) => ({ sync: { ...st.sync, user: null, hookToken: null, status: 'disabled' } }))
      }, 0)
    })

    void get().refreshRates()
    if (user) onSignedIn(user)
  }

  return {
    ready: false,
    trip: EMPTY_TRIP,
    destinations: [],
    expenses: [],
    settlements: [],
    groups: [],
    pendingJoin: null,
    rates: fallbackTable(),
    scope: 'trip',
    theme: 'dark',
    accent: DEFAULT_ACCENT,
    lang: 'en',
    online: true,
    sync: { user: null, hookToken: null, cursor: 0, pending: 0, status: 'idle', lastSyncAt: null },
    toast: null,
    sheet: { open: false },
    scopeEdit: null,
    setScopeEdit(id) {
      set({ scopeEdit: id })
    },

    init() {
      initPromise ??= initialize()
      return initPromise
    },

    async saveExpense(e) {
      await commit([toRecord('expense', { ...e, updatedAt: Date.now() })])
    },
    async importExpenses(list) {
      const now = Date.now()
      await commit(list.map((e) => toRecord('expense', { ...e, updatedAt: now })))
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
    async reorderDestinations(ids) {
      const now = Date.now()
      const byId = new Map(get().destinations.map((d) => [d.id, d]))
      const changed = ids.flatMap((id, order) => {
        const d = byId.get(id)
        return d && d.order !== order ? [toRecord('destination', { ...d, order, updatedAt: now })] : []
      })
      if (changed.length) await commit(changed)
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
      const { user } = get().sync
      if (!user) {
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
          if (adoptedUser !== user.id) {
            await adoptAccount(user)
          } else {
            const outbox = await getOutbox()
            const changes = await getRecords(outbox.map((o) => o.id))
            const json = await postSync(get().sync.cursor, changes)
            await ackOutbox(outbox)
            await applyRemote(json.changes)
            const remaining = (await getOutbox()).length
            const now = Date.now()
            await Promise.all([setMeta('cursor', json.cursor), setMeta('lastSyncAt', now)])
            set((s) => ({ sync: { ...s.sync, cursor: json.cursor, pending: remaining, lastSyncAt: now } }))
          }
          set((s) => ({ sync: { ...s.sync, status: 'idle' } }))
        } catch (err) {
          const lang = get().lang
          const message = err instanceof AuthError ? translate(lang, 'Session expired – please sign in again') : (err as Error).message
          set((s) => ({ sync: { ...s.sync, status: navigator.onLine ? 'error' : 'offline', error: message } }))
        } finally {
          syncing = null
        }
      })()
      return syncing
    },
    async signIn() {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}${BASE_PATH}/settings/`, queryParams: { prompt: 'select_account' } },
      })
      if (error) get().showToast(error.message, 'error')
    },
    async signOut() {
      // Push unsent changes first. If any are still not in the cloud afterwards (offline, server error),
      // stop: clearing the device now would lose them for good.
      if ((await getOutbox()).length) {
        await get().syncNow()
        if ((await getOutbox()).length) return false
      }
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
      adoptedUser = null
      records.clear()
      await clearData()
      await Promise.all([setMeta('userId', null), setMeta('user', null), setMeta('hookToken', null), setMeta('cursor', 0), setMeta('lastSyncAt', null)])
      set((s) => ({ ...derive(), groups: [], sync: { ...s.sync, user: null, hookToken: null, cursor: 0, pending: 0, lastSyncAt: null, status: 'disabled', error: undefined } }))
      await setMeta('groups', null)
      await commit(freshTrip())
      return true
    },
    async loadGroups() {
      if (!get().sync.user || !navigator.onLine) return
      try {
        const { groups } = await api<{ groups: Group[] }>('/groups')
        set({ groups })
        await setMeta('groups', groups)
      } catch {
        /* keep the cached groups */
      }
    },
    async createInviteLink(personId) {
      try {
        // The owner's trip must be on the server before friends can join it.
        if (get().sync.pending) await get().syncNow()
        const { code } = await api<{ code: string }>('/invite', {})
        return `${window.location.origin}${BASE_PATH}/?join=${encodeURIComponent(code)}${personId ? `&as=${encodeURIComponent(personId)}` : ''}`
      } catch (err) {
        get().showToast((err as Error).message, 'error')
        return null
      }
    },
    async joinGroup(personId) {
      const code = get().pendingJoin
      if (!code) return false
      try {
        const res = await api<{ tripName: string }>('/join', { code, personId })
        localStorage.removeItem('np-join')
        localStorage.removeItem('np-join-as')
        set({ pendingJoin: null })
        await get().loadGroups()
        get().showToast(translate(get().lang, 'You joined “{name}”', { name: res.tripName }), 'success')
        return true
      } catch (err) {
        get().showToast((err as Error).message, 'error')
        return false
      }
    },
    dismissJoin() {
      localStorage.removeItem('np-join')
      localStorage.removeItem('np-join-as')
      set({ pendingJoin: null })
    },
    async groupWrite(space, recs) {
      try {
        await api('/groups/write', { space, records: recs })
        await get().loadGroups()
        return true
      } catch (err) {
        get().showToast((err as Error).message, 'error')
        return false
      }
    },
    async leaveGroup(space) {
      try {
        await api('/groups/leave', { space })
        const groups = get().groups.filter((g) => g.space !== space)
        set({ groups })
        await setMeta('groups', groups)
      } catch (err) {
        get().showToast((err as Error).message, 'error')
      }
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
    setAccent(accent) {
      localStorage.setItem('np-accent', accent)
      applyAccent(accent)
      set({ accent })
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

/**
 * Subscribe to just the listed fields: the component re-renders only when one of them changes (shallow compare),
 * not on every store update such as background sync status ticks.
 */
export function useAppState<K extends keyof AppState>(...keys: K[]): Pick<AppState, K> {
  return useApp(useShallow((s: AppState) => {
    const picked = {} as Pick<AppState, K>
    for (const k of keys) picked[k] = s[k]
    return picked
  }))
}

/** Translator bound to the current UI language: t('Left today'), t('Day {n} of {total}', { n, total }). */
export function useT() {
  const lang = useApp((s) => s.lang)
  return useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang])
}
