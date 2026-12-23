'use client'

import { motion } from 'framer-motion'
import {
  ArchiveRestore, Check, Download, LogOut, Moon, Palette, PlayCircle, Plus, RefreshCw, Sun, SunMoon, Trash2,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { BackupStatusRow } from '@/components/BackupStatus'
import { CategoryTile, Glyph } from '@/components/CategoryIcon'
import { PageSkeleton } from '@/components/ExpenseRow'
import { LogoMark, Wordmark } from '@/components/Logo'
import { openTutorial } from '@/components/TutorialSheet'
import { Segmented, SectionTitle } from '@/components/ui'
import { ACCENTS, shade } from '@/lib/accents'
import { CATEGORY_SWATCHES as SWATCHES } from '@/lib/categories'
import { GLYPH_GROUPS, suggestGlyph, type GlyphId } from '@/lib/glyphs'
import { isOwner } from '@/lib/client/ownerApi'
import { useAppState, useT, type Theme } from '@/lib/client/store'
import { currencyInfo, CURRENCIES, FALLBACK_RATES, rateToHome } from '@/lib/currencies'
import { expensesCsv, saveCsv } from '@/lib/exportCsv'
import { uid } from '@/lib/ids'
import type { CustomCategory } from '@/lib/types'

const GoogleIcon = () => (
  <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
  </svg>
)

export default function SettingsPage() {
  const { ready, trip, destinations, expenses, rates, theme, setTheme, accent, setAccent, sync, signIn, signOut, syncNow, refreshRates, setRateOverride, saveTrip, showToast } = useAppState('ready', 'trip', 'destinations', 'expenses', 'rates', 'theme', 'setTheme', 'accent', 'setAccent', 'sync', 'signIn', 'signOut', 'syncNow', 'refreshRates', 'setRateOverride', 'saveTrip', 'showToast')
  const t = useT()
  const [overrideDraft, setOverrideDraft] = useState<Record<string, string>>({})
  const [extraCurrency, setExtraCurrency] = useState('')
  const [catName, setCatName] = useState('')
  const [catColor, setCatColor] = useState(SWATCHES[0])
  const [catGlyph, setCatGlyph] = useState<GlyphId>('other')
  // The icon follows the name (e.g. "Yoga" → lotus) until one is picked by hand.
  const [glyphPicked, setGlyphPicked] = useState(false)
  const [editingCat, setEditingCat] = useState<string | null>(null)

  useEffect(() => {
    // Ask the browser not to evict offline data (expenses not yet synced live only on the device).
    void navigator.storage?.persist?.().catch(() => undefined)
  }, [])

  const used = useMemo(() => {
    const set = new Set<string>([...destinations.map((d) => d.currency), ...expenses.map((e) => e.currency), ...Object.keys(trip.rateOverrides), 'USD', 'EUR'])
    if (extraCurrency) set.add(extraCurrency)
    set.delete(trip.homeCurrency)
    return [...set]
  }, [destinations, expenses, trip.homeCurrency, trip.rateOverrides, extraCurrency])

  const [owner, setOwner] = useState(false)
  useEffect(() => {
    if (!sync.user) return setOwner(false)
    let live = true
    isOwner().then((o) => live && setOwner(o)).catch(() => {})
    return () => { live = false }
  }, [sync.user])

  if (!ready) return <PageSkeleton />
  const home = trip.homeCurrency
  const custom = trip.customCategories ?? []

  const resetCategoryForm = () => { setCatName(''); setCatGlyph('other'); setGlyphPicked(false); setEditingCat(null) }
  const addCategory = async () => {
    const label = catName.trim()
    if (!label) return
    if (editingCat) {
      await saveTrip({ customCategories: custom.map((c) => (c.id === editingCat ? { ...c, label, color: catColor, glyph: catGlyph } : c)) })
      showToast(t('Category “{name}” updated', { name: label }), 'success')
    } else {
      await saveTrip({ customCategories: [...custom, { id: uid('cat'), label, color: catColor, glyph: catGlyph }] })
      showToast(t('Category “{name}” added', { name: label }), 'success')
    }
    resetCategoryForm()
  }
  const editCategory = (c: CustomCategory) => {
    if (editingCat === c.id) return resetCategoryForm()
    setEditingCat(c.id); setCatName(c.label); setCatColor(c.color); setCatGlyph(c.glyph); setGlyphPicked(true)
  }
  const typeCategoryName = (name: string) => {
    setCatName(name)
    if (!glyphPicked) setCatGlyph(suggestGlyph(name) ?? 'other')
  }

  const signOutDevice = async () => {
    if (!confirm(t('Sign out? Your trip stays saved in the NomadPay cloud and is removed from this device.'))) return
    if (!(await signOut())) {
      showToast(t('Some changes are not backed up yet. Connect to the internet and try again.'), 'error')
      return
    }
    showToast(t('Signed out'), 'success')
  }

  return (
    <>
      <AppHeader page={t('Settings')} />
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
            <BackupStatusRow onRetry={() => void syncNow()} />
            <div className="flex items-center gap-5">
              {sync.status === 'error' && <button onClick={() => void signIn()} className="text-xs font-semibold text-aurora">{t('Sign in again')}</button>}
              <button onClick={signOutDevice} className="inline-flex items-center gap-1.5 text-xs font-semibold text-coral"><LogOut className="size-3.5" />{t('Sign out')}</button>
            </div>
          </div>
        ) : (
          <div className="card space-y-3 p-4 text-sm">
            <BackupStatusRow />
            <div className="font-semibold">{t('Save your trip in the cloud')}</div>
            <p className="text-xs text-muted">{t('Right now everything is saved only on this device. Sign in with Google to back it up to the NomadPay cloud (Supabase) and use it on your iPhone and computer. Nothing is stored in your Google account.')}</p>
            <button onClick={() => void signIn()} className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-white py-3 font-bold text-[#1f1f1f] shadow-sm">
              <GoogleIcon />{t('Continue with Google')}
            </button>
          </div>
        )}

        <button
          onClick={async () => {
            if (!expenses.some((e) => !e.deleted)) return showToast(t('No expenses to export yet'), 'error')
            const name = `${(trip.name || 'NomadPay').replace(/[\\/:*?"<>|]+/g, '').trim() || 'NomadPay'} expenses.csv`
            const res = await saveCsv(expensesCsv(trip, destinations, expenses, t), name)
            if (res !== 'cancelled') showToast(t('Expenses exported'), 'success')
          }}
          className="card mt-3 flex w-full items-center gap-3 p-4 text-start"
        >
          <span className="grid size-10 place-items-center rounded-xl bg-aurora/15 text-aurora"><Download className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{t('Export expenses')}</span>
            <span className="block text-xs text-muted">{t('A spreadsheet (CSV) of every expense, for Excel or Sheets')}</span>
          </span>
        </button>

        {owner && (
          <Link href="/admin" className="card mt-3 flex w-full items-center gap-3 p-4 text-start">
            <span className="grid size-10 place-items-center rounded-xl bg-aurora/15 text-aurora"><ArchiveRestore className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">{t('Restore from backup')}</span>
              <span className="block text-xs text-muted">{t('Owner only: bring a user’s data back from a weekly backup')}</span>
            </span>
          </Link>
        )}

        <SectionTitle>{t('Help')}</SectionTitle>
        <button onClick={openTutorial} className="card flex w-full items-center gap-3 p-4 text-start">
          <span className="grid size-10 place-items-center rounded-xl bg-aurora/15 text-aurora"><PlayCircle className="size-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{t('How to use NomadPay')}</span>
            <span className="block text-xs text-muted">{t('Watch the video guide')}</span>
          </span>
        </button>

        <SectionTitle>{t('Appearance')}</SectionTitle>
        <div className="card space-y-3 p-3">
          <div>
            <div className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold text-muted"><Palette className="size-3.5" />{t('App colour')}</div>
            <div className="grid grid-cols-4 gap-2">
              {ACCENTS.map((a) => {
                const on = accent === a.id
                return (
                  <motion.button
                    key={a.id} whileTap={{ scale: 0.92 }} onClick={() => setAccent(a.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 transition-colors ${on ? 'bg-surface-3' : 'bg-surface-2'}`}
                    aria-pressed={on} aria-label={t(a.label)}
                  >
                    <span
                      className="grid size-9 place-items-center rounded-full"
                      style={{
                        background: `linear-gradient(140deg, ${a.dark.neon}, ${a.dark.accent} 55%, ${shade(a.dark.accent, 0.45)})`,
                        boxShadow: on ? `0 0 0 2px var(--surface), 0 0 0 4px ${a.dark.accent}, 0 0 16px ${a.dark.accent}88` : `inset 0 1px 0 rgba(255,255,255,0.35)`,
                      }}
                    >
                      {on && <Check className="size-4" style={{ color: a.dark.on }} strokeWidth={3} />}
                    </span>
                    <span className="w-full truncate text-center text-[11px] font-semibold leading-tight">{t(a.label)}</span>
                  </motion.button>
                )
              })}
            </div>
          </div>
          <Segmented<Theme>
            id="theme" value={theme} onChange={setTheme}
            options={[
              { value: 'system', label: <span className="inline-flex items-center gap-1.5"><SunMoon className="size-3.5" />{t('Auto')}</span> },
              { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun className="size-3.5" />{t('Light')}</span> },
              { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon className="size-3.5" />{t('Dark')}</span> },
            ]}
          />
          {theme === 'system' && <p className="px-1 text-xs text-muted">{t('Follows your phone’s light / dark setting')}</p>}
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
                <span key={c.id} className={`inline-flex items-center gap-1.5 rounded-full py-1 pe-2 ps-1.5 text-sm font-semibold ${editingCat === c.id ? 'ring-2 ring-current' : ''}`} style={{ background: `${c.color}22`, color: c.color }}>
                  <button onClick={() => editCategory(c)} className="inline-flex items-center gap-1.5" aria-label={t('Edit {name}', { name: c.label })}>
                    <Glyph glyph={c.glyph} className="size-4" /><span dir="auto">{c.label}</span>
                  </button>
                  <button onClick={() => { saveTrip({ customCategories: custom.filter((x) => x.id !== c.id) }); if (editingCat === c.id) resetCategoryForm() }} aria-label={t('Remove')}><Trash2 className="size-3.5" /></button>
                </span>
              ))}
            </div>
          )}
          {editingCat && <p className="mb-2 text-xs text-muted">{t('Editing a category — change it below and tap ✓.')}</p>}
          <div className="flex gap-2">
            <CategoryTile color={catColor} glyph={catGlyph} className="size-10 rounded-xl" glyphClass="size-5" />
            <div className="relative flex-1">
              <input className="field py-2" placeholder={t('e.g. Diving, Gifts, Laundry')} value={catName} dir="auto" onChange={(e) => typeCategoryName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCategory()} />
            </div>
            <button onClick={addCategory} disabled={!catName.trim()} className="grid size-10 place-items-center rounded-xl bg-aurora text-on-accent disabled:opacity-40" aria-label={editingCat ? t('Save') : t('Add')}>
              {editingCat ? <Check className="size-4" /> : <Plus className="size-4" />}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-10 gap-1.5">
            {SWATCHES.map((c) => <button key={c} onClick={() => setCatColor(c)} className={`aspect-square rounded-full ${catColor === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }} aria-label={c} />)}
          </div>
          {GLYPH_GROUPS.map((g) => (
            <div key={g.label} className="mt-3">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{t(g.label)}</div>
              <div className="flex flex-wrap gap-1.5">
                {g.glyphs.map((glyph) => (
                  <motion.button
                    key={glyph} whileTap={{ scale: 0.9 }} onClick={() => { setCatGlyph(glyph); setGlyphPicked(true) }}
                    className={`grid size-9 shrink-0 place-items-center rounded-xl ${catGlyph === glyph ? 'text-on-accent' : 'bg-surface-2 text-muted'}`}
                    style={catGlyph === glyph ? { background: catColor } : undefined} aria-label={glyph} aria-pressed={catGlyph === glyph}
                  >
                    <Glyph glyph={glyph} className="size-4" />
                  </motion.button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center gap-1 pb-2 text-center">
          <LogoMark className="size-14" />
          <Wordmark className="text-lg" />
          <div className="text-[11px] uppercase tracking-[0.18em] text-faint">{t('Travel Budget & Expenses')}</div>
        </div>
      </div>
    </>
  )
}
