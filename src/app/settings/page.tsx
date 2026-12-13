'use client'

import { motion } from 'framer-motion'
import {
  BellRing, Cloud, Database, FileJson, FileSpreadsheet, HardDrive, KeyRound, Languages, Moon, Plus, RefreshCw, RotateCcw, Smartphone, Sun, SunMoon, Tags, Trash2, Upload,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { ConnectDevice } from '@/components/ConnectDevice'
import { Glyph } from '@/components/CategoryIcon'
import { PageSkeleton } from '@/components/ExpenseRow'
import { LogoMark, Wordmark } from '@/components/Logo'
import { ShortcutGuideSheet } from '@/components/ShortcutGuide'
import { Segmented, SectionTitle, Toggle } from '@/components/ui'
import { CATEGORIES } from '@/lib/categories'
import { exportCSV, exportJSON, parseBackup } from '@/lib/client/export'
import { useApp, useT, type Lang, type Theme } from '@/lib/client/store'
import { currencyInfo, CURRENCIES, FALLBACK_RATES, rateToHome } from '@/lib/currencies'
import { uid } from '@/lib/ids'
import type { BuiltinCategoryId } from '@/lib/types'

const SWATCHES = ['#19D3C5', '#5CB8FF', '#4ADE80', '#FFA94D', '#FF7AB8', '#C77DFF', '#FF6B6B', '#8FA8B8']

export default function SettingsPage() {
  const s = useApp()
  const { ready, trip, destinations, expenses, settlements, rates, theme, setTheme, lang, setLang, sync, setToken, syncNow, refreshRates, setRateOverride, saveTrip, showToast } = s
  const t = useT()
  const [guide, setGuide] = useState(false)
  const [tokenDraft, setTokenDraft] = useState('')
  const [overrideDraft, setOverrideDraft] = useState<Record<string, string>>({})
  const [extraCurrency, setExtraCurrency] = useState('')
  const [catName, setCatName] = useState('')
  const [catColor, setCatColor] = useState(SWATCHES[0])
  const [catGlyph, setCatGlyph] = useState<BuiltinCategoryId>('other')
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null)
  const [notifyPerm, setNotifyPerm] = useState<NotificationPermission | 'unsupported'>('default')

  useEffect(() => {
    setNotifyPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
    void refreshStorage()
  }, [])

  async function refreshStorage() {
    if (!navigator.storage?.estimate) return
    const [est, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.() ?? Promise.resolve(false)])
    setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted })
  }

  const used = useMemo(() => {
    const set = new Set<string>([...destinations.map((d) => d.currency), ...expenses.map((e) => e.currency), ...Object.keys(trip.rateOverrides), 'USD', 'EUR'])
    if (extraCurrency) set.add(extraCurrency)
    set.delete(trip.homeCurrency)
    return [...set]
  }, [destinations, expenses, trip.homeCurrency, trip.rateOverrides, extraCurrency])

  if (!ready) return <PageSkeleton />
  const home = trip.homeCurrency
  const custom = trip.customCategories ?? []

  const importBackup = async (file: File) => {
    try {
      const b = parseBackup(await file.text())
      if (!confirm(t('Replace current data with backup from {date} ({n} expenses)?', { date: b.exportedAt.slice(0, 10), n: b.expenses.length }))) return
      await s.replaceAll(b)
      showToast(t('Backup restored'), 'success')
    } catch (err) {
      showToast((err as Error).message, 'error')
    }
  }

  const addCategory = async () => {
    const label = catName.trim()
    if (!label) return
    await saveTrip({ customCategories: [...custom, { id: uid('cat'), label, color: catColor, glyph: catGlyph }] })
    setCatName('')
    showToast(t('Category “{name}” added', { name: label }), 'success')
  }

  const toggleNotifications = async (on: boolean) => {
    if (!on || typeof Notification === 'undefined') return
    setNotifyPerm(await Notification.requestPermission())
  }

  const clearCaches = async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((k) => k.startsWith('np-')).map((k) => caches.delete(k)))
    await refreshStorage()
    showToast(t('Offline cache cleared — it rebuilds as you browse'), 'success')
  }

  const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`

  return (
    <>
      <AppHeader title={t('Settings')} subtitle="NomadPay" />
      <div className="px-4 pt-2">
        <SectionTitle>{t('Appearance')}</SectionTitle>
        <div className="card space-y-3 p-3">
          <Segmented<Theme>
            id="theme" value={theme} onChange={setTheme}
            options={[
              { value: 'system', label: <span className="inline-flex items-center gap-1.5"><SunMoon className="size-3.5" />{t('Auto')}</span> },
              { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun className="size-3.5" />{t('Light')}</span> },
              { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon className="size-3.5" />{t('Dark')}</span> },
            ]}
          />
          {theme === 'system' && <p className="px-1 text-xs text-muted">{t('Follows your phone’s light / dark setting')}</p>}
          <div className="flex items-center gap-2">
            <Languages className="size-4 shrink-0 text-muted" />
            <div className="flex-1"><Segmented<Lang> id="lang" value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'he', label: 'עברית' }]} /></div>
          </div>
        </div>

        <SectionTitle>{t('Apple Wallet automation')}</SectionTitle>
        <button onClick={() => setGuide(true)} className="card flex w-full items-center gap-3 p-4 text-start">
          <span className="grid size-11 place-items-center rounded-2xl bg-aurora/10 text-aurora"><Smartphone className="size-5" /></span>
          <span className="flex-1">
            <span className="block font-bold">{t('iOS Shortcut setup guide')}</span>
            <span className="block text-xs text-muted">{t('Webhook URL, bearer token & 60-second walkthrough')}</span>
          </span>
        </button>
        <div className="card mt-2 px-3">
          <Toggle
            checked={notifyPerm === 'granted'} onChange={toggleNotifications} icon={<BellRing className="size-4" />}
            label={t('Notify me when Apple Pay expenses arrive')}
            hint={notifyPerm === 'unsupported' ? t('Not supported in this browser (install the app to your Home Screen on iOS)') : notifyPerm === 'denied' ? t('Blocked — enable notifications in browser settings') : t('In-app banner always; system notification when the app is in the background')}
          />
        </div>

        <SectionTitle>{t('Cloud sync')}</SectionTitle>
        <div className="card space-y-3 p-4 text-sm">
          <div className="flex items-center gap-2">
            <Cloud className={`size-4 ${sync.status === 'error' ? 'text-coral' : sync.token ? 'text-aurora' : 'text-muted'}`} />
            <span className="flex-1 font-semibold">
              {sync.token ? (sync.status === 'error' ? sync.error : sync.status === 'syncing' ? t('Syncing…') : t('Connected · real-time')) : t('Local only — offline on this device')}
            </span>
            {sync.token && <button onClick={() => void syncNow()} className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-semibold"><RefreshCw className={`size-3 ${sync.status === 'syncing' ? 'animate-spin' : ''}`} />{t('Sync')}</button>}
          </div>
          <div className="num text-xs text-muted">
            {t('{n} changes queued offline', { n: sync.pending })} · {t('last sync {when}', { when: sync.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleString() : t('never') })}
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input className="field py-2 ps-9 font-mono text-xs" type="password" autoComplete="off" dir="ltr" placeholder={sync.token ? '•••••••• (saved)' : 'NOMADPAY_API_TOKEN'} value={tokenDraft} onChange={(e) => setTokenDraft(e.target.value)} />
            </div>
            <button disabled={!tokenDraft.trim()} onClick={async () => { await setToken(tokenDraft); setTokenDraft(''); showToast(t('Token saved'), 'success') }} className="rounded-xl bg-aurora px-4 text-sm font-bold text-on-accent disabled:opacity-40">{t('Save')}</button>
          </div>
          {sync.token && <button onClick={() => setToken(null)} className="text-xs font-semibold text-coral">{t('Disconnect this device')}</button>}
          <p className="text-xs text-muted">{t('Expenses are always saved on this device first (IndexedDB) and sync when online. The same token authorises the Apple Pay webhook.')}</p>
        </div>

        <ConnectDevice />

        <SectionTitle action={<button onClick={async () => { await refreshRates(); showToast(t('Rates refreshed'), 'success') }} className="inline-flex items-center gap-1 text-xs font-semibold text-aurora"><RefreshCw className="size-3" />{t('Refresh')}</button>}>{t('Currency manager')}</SectionTitle>
        <div className="card p-4">
          <div className="mb-3 flex items-center gap-2 text-xs">
            <span className={`rounded px-1.5 py-0.5 font-bold uppercase ${rates.source === 'live' ? 'bg-aurora/15 text-aurora' : rates.source === 'cached' ? 'bg-cyan/15 text-cyan' : 'bg-amber/15 text-amber'}`}>{t(rates.source)}</span>
            <span className="text-muted">{rates.fetchedAt ? t('Updated {when}', { when: new Date(rates.fetchedAt).toLocaleString() }) : t('Built-in offline rates')}</span>
          </div>
          <div className="divide-y divide-line" dir="ltr">
            {used.map((code) => {
              const r = rateToHome(code, home, rates, trip.rateOverrides)
              const overridden = trip.rateOverrides[code] !== undefined
              const draft = overrideDraft[code]
              return (
                <div key={code} className="flex items-center gap-2 py-2.5 text-sm">
                  <span className="w-12 font-bold">{code}</span>
                  <span className="num flex-1 text-muted">1 {currencyInfo(code).symbol} = {r.rate < 0.01 ? r.rate.toFixed(6) : r.rate.toFixed(4)} {home}</span>
                  <input
                    type="number" inputMode="decimal" step="any" className={`field num w-28 py-1.5 text-xs ${overridden ? 'border-gold/70' : ''}`}
                    placeholder={`${(rates.rates[code] ?? FALLBACK_RATES[code] ?? 0).toPrecision(5)}/$`}
                    value={draft ?? (overridden ? String(trip.rateOverrides[code]) : '')}
                    onChange={(e) => setOverrideDraft({ ...overrideDraft, [code]: e.target.value })}
                    onBlur={async () => {
                      if (draft === undefined) return
                      await setRateOverride(code, parseFloat(draft) || null)
                      setOverrideDraft(({ [code]: _, ...rest }) => rest)
                    }}
                    aria-label={`${code} per USD override`}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <select className="field flex-1 py-2 text-sm" value="" onChange={(e) => setExtraCurrency(e.target.value)} aria-label={t('Add currency')}>
              <option value="">{t('+ Add currency')}</option>
              {CURRENCIES.filter((c) => !used.includes(c.code) && c.code !== home).map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.code} — {c.name}</option>)}
            </select>
          </div>
          <p className="mt-2 text-xs text-muted">{t('Manual override = units per 1 USD (e.g. your ATM’s real rate). Applies to new expenses; leave empty for daily live rates.')}</p>
        </div>

        <SectionTitle>{t('Custom categories')}</SectionTitle>
        <div className="card p-4">
          {custom.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {custom.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full py-1 pe-2 ps-1.5 text-sm font-semibold" style={{ background: `${c.color}22`, color: c.color }}>
                  <Glyph glyph={c.glyph} className="size-4" />{c.label}
                  <button onClick={() => saveTrip({ customCategories: custom.filter((x) => x.id !== c.id) })} aria-label={t('Remove')}><Trash2 className="size-3.5" /></button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tags className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input className="field py-2 ps-9" placeholder={t('e.g. Diving, Gifts, Laundry')} value={catName} dir="auto" onChange={(e) => setCatName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCategory()} />
            </div>
            <button onClick={addCategory} disabled={!catName.trim()} className="grid size-10 place-items-center rounded-xl bg-aurora text-on-accent disabled:opacity-40" aria-label={t('Add')}><Plus className="size-4" /></button>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {SWATCHES.map((c) => <button key={c} onClick={() => setCatColor(c)} className={`size-7 rounded-full ${catColor === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }} aria-label={c} />)}
          </div>
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
            {CATEGORIES.map((c) => (
              <motion.button key={c.id} whileTap={{ scale: 0.9 }} onClick={() => setCatGlyph(c.glyph)} className={`grid size-9 shrink-0 place-items-center rounded-xl ${catGlyph === c.glyph ? 'text-on-accent' : 'bg-surface-2 text-muted'}`} style={catGlyph === c.glyph ? { background: catColor } : undefined} aria-label={t(c.label)}>
                <Glyph glyph={c.glyph} className="size-4" />
              </motion.button>
            ))}
          </div>
        </div>

        <SectionTitle>{t('Offline cache')}</SectionTitle>
        <div className="card space-y-2 p-4 text-sm">
          <div className="flex items-center gap-2">
            <HardDrive className="size-4 text-muted" />
            <span className="num flex-1">{storage ? t('{used} used of {quota}', { used: mb(storage.usage), quota: mb(storage.quota) }) : t('Storage info unavailable')}</span>
            {storage && <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${storage.persisted ? 'bg-aurora/15 text-aurora' : 'bg-amber/15 text-amber'}`}>{storage.persisted ? t('persistent') : t('best-effort')}</span>}
          </div>
          <div className="num text-xs text-muted">{t('{n} expenses stored on this device · {q} waiting to sync', { n: expenses.length, q: sync.pending })}</div>
          <div className="flex gap-2 pt-1">
            {storage && !storage.persisted && (
              <button onClick={async () => { await navigator.storage.persist?.(); await refreshStorage() }} className="flex-1 rounded-xl bg-surface-2 py-2 text-xs font-semibold">{t('Keep data permanently')}</button>
            )}
            <button onClick={clearCaches} className="flex-1 rounded-xl bg-surface-2 py-2 text-xs font-semibold">{t('Clear cached app files')}</button>
          </div>
        </div>

        <SectionTitle>{t('Data')}</SectionTitle>
        <div className="card divide-y divide-line">
          <button onClick={() => exportCSV(trip, destinations, expenses)} className="flex w-full items-center gap-3 p-4 text-start text-sm font-semibold"><FileSpreadsheet className="size-4 text-aurora" />{t('Export CSV')}</button>
          <button onClick={() => exportJSON(trip, destinations, expenses, settlements)} className="flex w-full items-center gap-3 p-4 text-start text-sm font-semibold"><FileJson className="size-4 text-steel" />{t('Download JSON backup')}</button>
          <label className="flex w-full cursor-pointer items-center gap-3 p-4 text-sm font-semibold">
            <Upload className="size-4 text-cyan" />{t('Restore from backup')}
            <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = '' }} />
          </label>
          <button onClick={async () => { if (confirm(t('Replace everything with the demo East Asia trip?'))) { await s.resetToDemo(); showToast(t('Demo trip loaded'), 'success') } }} className="flex w-full items-center gap-3 p-4 text-start text-sm font-semibold"><RotateCcw className="size-4 text-amber" />{t('Reload demo trip')}</button>
          <button onClick={async () => { if (confirm(t('Delete all expenses and destinations and start a fresh trip?'))) { await s.startEmptyTrip(); showToast(t('Fresh trip started'), 'success') } }} className="flex w-full items-center gap-3 p-4 text-start text-sm font-semibold text-coral"><Database className="size-4" />{t('Start an empty trip')}</button>
        </div>

        <div className="mt-8 flex flex-col items-center gap-1 pb-2 text-center">
          <LogoMark className="size-14" />
          <Wordmark className="text-lg" />
          <div className="text-[11px] uppercase tracking-[0.18em] text-faint">{t('Travel Budget & Expenses')}</div>
        </div>
      </div>
      <ShortcutGuideSheet open={guide} onClose={() => setGuide(false)} />
    </>
  )
}
