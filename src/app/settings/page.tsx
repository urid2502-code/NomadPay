'use client'

import { motion } from 'framer-motion'
import {
  BellRing, Cloud, Languages, Lock, LogOut, Moon, Plus, RefreshCw, Smartphone, Sun, SunMoon, Tags, Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { Glyph } from '@/components/CategoryIcon'
import { PageSkeleton } from '@/components/ExpenseRow'
import { LockScreenGuideSheet } from '@/components/LockScreenGuide'
import { LogoMark, Wordmark } from '@/components/Logo'
import { ShortcutGuideSheet } from '@/components/ShortcutGuide'
import { Segmented, SectionTitle, Toggle } from '@/components/ui'
import { CATEGORIES } from '@/lib/categories'
import { useApp, useT, type Lang, type Theme } from '@/lib/client/store'
import { currencyInfo, CURRENCIES, FALLBACK_RATES, rateToHome } from '@/lib/currencies'
import { uid } from '@/lib/ids'
import type { BuiltinCategoryId } from '@/lib/types'

const SWATCHES = ['#19D3C5', '#5CB8FF', '#4ADE80', '#FFA94D', '#FF7AB8', '#C77DFF', '#FF6B6B', '#8FA8B8']

const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
  </svg>
)

export default function SettingsPage() {
  const s = useApp()
  const { ready, trip, destinations, expenses, rates, theme, setTheme, lang, setLang, sync, signIn, signOut, syncNow, refreshRates, setRateOverride, saveTrip, showToast } = s
  const t = useT()
  const [guide, setGuide] = useState(false)
  const [lockGuide, setLockGuide] = useState(false)
  const [overrideDraft, setOverrideDraft] = useState<Record<string, string>>({})
  const [extraCurrency, setExtraCurrency] = useState('')
  const [catName, setCatName] = useState('')
  const [catColor, setCatColor] = useState(SWATCHES[0])
  const [catGlyph, setCatGlyph] = useState<BuiltinCategoryId>('other')
  const [notifyPerm, setNotifyPerm] = useState<NotificationPermission | 'unsupported'>('default')

  useEffect(() => {
    setNotifyPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
    // Ask the browser not to evict offline data (expenses not yet synced live only on the device).
    void navigator.storage?.persist?.().catch(() => undefined)
  }, [])

  const used = useMemo(() => {
    const set = new Set<string>([...destinations.map((d) => d.currency), ...expenses.map((e) => e.currency), ...Object.keys(trip.rateOverrides), 'USD', 'EUR'])
    if (extraCurrency) set.add(extraCurrency)
    set.delete(trip.homeCurrency)
    return [...set]
  }, [destinations, expenses, trip.homeCurrency, trip.rateOverrides, extraCurrency])

  if (!ready) return <PageSkeleton />
  const home = trip.homeCurrency
  const custom = trip.customCategories ?? []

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

  const signOutDevice = async () => {
    if (!confirm(t('Sign out? Your trip stays saved in the NomadPay cloud and is removed from this device.'))) return
    await signOut()
    showToast(t('Signed out'), 'success')
  }

  return (
    <>
      <AppHeader title={t('Settings')} subtitle="NomadPay" />
      <div className="px-4 pt-2">
        <SectionTitle>{t('Account')}</SectionTitle>
        {sync.user ? (
          <div className="card space-y-3 p-4 text-sm">
            <div className="flex items-center gap-3">
              {sync.user.avatar
                ? <img src={sync.user.avatar} alt="" referrerPolicy="no-referrer" className="size-11 rounded-full" />
                : <span className="grid size-11 place-items-center rounded-full bg-aurora/15 text-lg font-bold text-aurora">{(sync.user.name ?? sync.user.email).slice(0, 1).toUpperCase()}</span>}
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{sync.user.name ?? sync.user.email}</div>
                <div className="truncate text-xs text-muted" dir="ltr">{sync.user.email}</div>
              </div>
              <button onClick={() => void syncNow()} className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs font-semibold">
                <RefreshCw className={`size-3 ${sync.status === 'syncing' ? 'animate-spin' : ''}`} />{t('Sync')}
              </button>
            </div>
            <div className={`flex items-center gap-2 text-xs ${sync.status === 'error' ? 'text-coral' : 'text-muted'}`}>
              <Cloud className={`size-3.5 ${sync.status === 'error' ? '' : 'text-aurora'}`} />
              <span className="num">
                {sync.status === 'error' ? sync.error : sync.status === 'syncing' ? t('Syncing…') : t('Saved in the NomadPay cloud · last sync {when}', { when: sync.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleTimeString() : t('never') })}
                {sync.pending > 0 && ` · ${t('{n} queued', { n: sync.pending })}`}
              </span>
            </div>
            {sync.status === 'error' && <button onClick={() => void signIn()} className="text-xs font-semibold text-aurora">{t('Sign in again')}</button>}
            <button onClick={signOutDevice} className="inline-flex items-center gap-1.5 text-xs font-semibold text-coral"><LogOut className="size-3.5" />{t('Sign out')}</button>
          </div>
        ) : (
          <div className="card space-y-3 p-4 text-sm">
            <div className="font-semibold">{t('Save your trip in the cloud')}</div>
            <p className="text-xs text-muted">{t('Right now everything is saved only on this device. Sign in with Google to back it up to the NomadPay cloud (Supabase) and use it on your iPhone and computer. Nothing is stored in your Google account.')}</p>
            <button onClick={() => void signIn()} className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-white py-3 font-bold text-[#1f1f1f] shadow-sm">
              <GoogleIcon />{t('Continue with Google')}
            </button>
          </div>
        )}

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
        <button onClick={() => setLockGuide(true)} className="card mt-2 flex w-full items-center gap-3 p-4 text-start">
          <span className="grid size-11 place-items-center rounded-2xl bg-cyan/10 text-cyan"><Lock className="size-5" /></span>
          <span className="flex-1">
            <span className="block font-bold">{t('Lock Screen quick add')}</span>
            <span className="block text-xs text-muted">{t('Log an expense from the Lock Screen in 3 taps')}</span>
          </span>
        </button>
        <div className="card mt-2 px-3">
          <Toggle
            checked={notifyPerm === 'granted'} onChange={toggleNotifications} icon={<BellRing className="size-4" />}
            label={t('Notify me when Apple Pay expenses arrive')}
            hint={notifyPerm === 'unsupported' ? t('Not supported in this browser (install the app to your Home Screen on iOS)') : notifyPerm === 'denied' ? t('Blocked — enable notifications in browser settings') : t('In-app banner always; system notification when the app is in the background')}
          />
        </div>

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

        <div className="mt-8 flex flex-col items-center gap-1 pb-2 text-center">
          <LogoMark className="size-14" />
          <Wordmark className="text-lg" />
          <div className="text-[11px] uppercase tracking-[0.18em] text-faint">{t('Travel Budget & Expenses')}</div>
        </div>
      </div>
      <ShortcutGuideSheet open={guide} onClose={() => setGuide(false)} />
      <LockScreenGuideSheet open={lockGuide} onClose={() => setLockGuide(false)} />
    </>
  )
}
