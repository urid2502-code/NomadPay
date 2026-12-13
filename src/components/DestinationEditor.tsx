'use client'

import { countries } from 'country-flag-icons'
import { CalendarDays, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { destinationBudget } from '@/lib/budget'
import { useApp, useT } from '@/lib/client/store'
import { CURRENCIES, currencyInfo, formatMoney } from '@/lib/currencies'
import { addDays, spanDays, todayISO } from '@/lib/dates'
import { COUNTRY_CURRENCY, countryCodeOf, flagEmojiFromCode, flagPalette } from '@/lib/flags'
import { uid } from '@/lib/ids'
import type { Destination } from '@/lib/types'
import { Flag } from './Flag'
import { Sheet } from './Sheet'
import { Segmented } from './ui'

const GRADIENTS: [string, string][] = [
  ['#19D3C5', '#5CB8FF'], ['#FF6B6B', '#FFA94D'], ['#C77DFF', '#FF7AB8'], ['#4ADE80', '#19D3C5'],
  ['#FFA94D', '#F5B544'], ['#19D3C5', '#0A7075'], ['#3D9BFF', '#5CB8FF'], ['#8FA8B8', '#6BB8DE'],
]

/** Add / edit a destination leg. `value`: destination to edit, 'new' to create, null when closed. */
export function DestinationEditor({ value, onClose, onDelete, onSaved }: { value: Destination | 'new' | null; onClose: () => void; onDelete: (id: string) => void; onSaved?: (d: Destination) => void }) {
  const { trip, destinations, saveDestination, convert, showToast, lang } = useApp()
  const t = useT()
  const home = trip.homeCurrency
  const last = destinations[destinations.length - 1]
  const start = last ? addDays(last.endDate, 1) : trip.startDate > todayISO() ? trip.startDate : todayISO()
  const initial: Destination = value && value !== 'new' ? value : {
    id: uid('dst'), name: '', countryCode: '', flag: '🌏', gradient: GRADIENTS[destinations.length % GRADIENTS.length],
    startDate: start, endDate: addDays(start, 13), currency: 'USD', budgetMode: 'total', budgetAmount: 0, updatedAt: 0,
  }
  const [d, setD] = useState<Destination>(initial)
  const [budgetCurrency, setBudgetCurrency] = useState(initial.budgetInput?.currency ?? home)
  const [budgetValue, setBudgetValue] = useState(String(initial.budgetInput?.amount ?? (initial.budgetAmount || '')))
  const set = <K extends keyof Destination>(k: K, v: Destination[K]) => setD((x) => ({ ...x, [k]: v }))
  const flagColors = flagPalette(countryCodeOf(d))

  const countryOptions = useMemo(() => {
    const names = new Intl.DisplayNames([lang === 'he' ? 'he' : 'en'], { type: 'region' })
    return countries
      .filter((c) => /^[A-Z]{2}$/.test(c) && c !== 'EU' && (!c.startsWith('X') || c === 'XK'))
      .map((c) => [c, names.of(c) ?? c] as const)
      .sort((a, b) => a[1].localeCompare(b[1], lang))
  }, [lang])

  /** Picking a country sets its flag, fills an empty/auto name and suggests the local currency. */
  const pickCountry = (code: string) => {
    const names = new Intl.DisplayNames(['en'], { type: 'region' })
    const prevAuto = d.countryCode ? names.of(d.countryCode) : ''
    setD((x) => ({
      ...x,
      countryCode: code,
      flag: code ? flagEmojiFromCode(code) : '🌏',
      name: !x.name.trim() || x.name === prevAuto ? (code ? names.of(code) ?? x.name : x.name) : x.name,
      currency: COUNTRY_CURRENCY[code] ?? x.currency,
      gradient: flagPalette(code) ?? x.gradient,
    }))
    if (!budgetValue && COUNTRY_CURRENCY[code]) setBudgetCurrency(COUNTRY_CURRENCY[code])
  }

  const amount = Math.max(0, Number(budgetValue) || 0)
  const homeAmount = Math.round(convert(amount, budgetCurrency).homeAmount)
  const preview: Destination = { ...d, budgetAmount: homeAmount }

  const save = async () => {
    if (!d.name.trim()) return showToast(t('Give it a name'), 'error')
    if (d.endDate < d.startDate) return showToast(t('End date must be after start'), 'error')
    const saved = { ...preview, name: d.name.trim(), budgetInput: { amount, currency: budgetCurrency } }
    await saveDestination(saved)
    if (onSaved) return onSaved(saved)
    showToast(t('{name} saved', { name: d.name }), 'success')
    onClose()
  }

  return (
    <Sheet
      open={!!value} onClose={onClose} title={value === 'new' ? t('New destination') : t('Edit destination')}
      footer={
        <div className="flex gap-2">
          {value && value !== 'new' && <button onClick={() => onDelete(d.id)} className="grid w-14 place-items-center rounded-2xl bg-coral/10 text-coral" aria-label={t('Delete')}><Trash2 className="size-5" /></button>}
          <button onClick={save} className="flex-1 rounded-2xl bg-aurora py-3.5 font-extrabold text-on-accent">{t('Save destination')}</button>
        </div>
      }
    >
      <div className="relative mb-1.5 flex items-center gap-3 overflow-hidden rounded-2xl border border-line bg-surface-2 p-3 ps-4">
        <span className="absolute inset-y-0 start-0 w-1" style={{ background: `linear-gradient(180deg, ${d.gradient[0]}, ${d.gradient[1]})` }} />
        <label className="relative grid size-14 shrink-0 cursor-pointer place-items-center rounded-xl bg-surface">
          <Flag d={d} size="lg" />
          <select className="absolute inset-0 cursor-pointer opacity-0" value={countryCodeOf(d) ?? ''} onChange={(e) => pickCountry(e.target.value)} aria-label={t('Country')}>
            <option value="">—</option>
            {countryOptions.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        <input className="min-w-0 flex-1 bg-transparent text-2xl font-bold outline-none placeholder:text-faint" placeholder={t('Country / region')} value={d.name} dir="auto" onChange={(e) => set('name', e.target.value)} />
      </div>
      <p className="mb-4 px-1 text-xs text-muted">{t('Tap the flag to choose a country')}</p>
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        {[...(flagColors ? [flagColors] : []), ...GRADIENTS].map((g, i) => {
          const selected = d.gradient.join() === g.join()
          return (
            <button
              key={`${i}-${g.join()}`} onClick={() => set('gradient', g)}
              className={`relative size-9 overflow-hidden rounded-full ${selected ? 'ring-2 ring-neon ring-offset-2 ring-offset-surface' : ''}`}
              style={{ background: `linear-gradient(135deg, ${g[0]} 50%, ${g[1]} 50%)` }}
              aria-label={i === 0 && flagColors ? t('Flag colors') : t('Cover gradient')}
            >
              {i === 0 && flagColors && <span className="absolute inset-0 grid place-items-center bg-black/25"><Flag d={d} size="xs" /></span>}
            </button>
          )
        })}
      </div>
      <p className="mb-4 px-1 text-xs text-muted">{flagColors ? t('Colors are taken from the flag – or pick your own') : t('Pick a color')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted"><CalendarDays className="size-3" />{t('Start')}</span><input type="date" className="field num" value={d.startDate} onChange={(e) => set('startDate', e.target.value)} /></label>
        <label><span className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted"><CalendarDays className="size-3" />{t('End')}</span><input type="date" className="field num" value={d.endDate} onChange={(e) => set('endDate', e.target.value)} /></label>
      </div>
      <label className="mt-3 block">
        <span className="mb-1 block text-xs font-semibold text-muted">{t('Local currency')}</span>
        <select className="field" value={d.currency} onChange={(e) => { set('currency', e.target.value); if (!budgetValue) setBudgetCurrency(e.target.value) }}>
          {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.code} — {c.name}</option>)}
        </select>
      </label>
      <div className="mt-3">
        <span className="mb-1 block text-xs font-semibold text-muted">{t('Budget')}</span>
        <Segmented id="budget-mode" value={d.budgetMode} onChange={(v) => set('budgetMode', v)} options={[{ value: 'total', label: t('Fixed total') }, { value: 'daily', label: t('Daily target') }]} />
        <div className="mt-2 flex items-center gap-2">
          <input type="number" inputMode="decimal" className="field num flex-1 text-lg font-bold" value={budgetValue} placeholder="0" onChange={(e) => setBudgetValue(e.target.value)} />
          <select className="field w-28" value={budgetCurrency} onChange={(e) => setBudgetCurrency(e.target.value)} aria-label={t('Budget currency')}>
            {[...new Set([d.currency, home, 'USD'])].map((c) => <option key={c} value={c}>{currencyInfo(c).symbol} {c}</option>)}
          </select>
        </div>
        <div className="num mt-1.5 text-xs text-muted">
          {budgetCurrency !== home && <>≈ {formatMoney(homeAmount, home)}{d.budgetMode === 'daily' ? t('/day') : ''} · </>}
          {t('{amount} over {n} days', { amount: formatMoney(destinationBudget(preview), home), n: spanDays(d.startDate, d.endDate) })}
        </div>
      </div>
    </Sheet>
  )
}
