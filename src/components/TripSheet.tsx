'use client'

import { Infinity } from 'lucide-react'
import { useEffect, useState } from 'react'
import { destinationBudget } from '@/lib/budget'
import { useAppState, useT } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { addDays, spanDays, todayISO } from '@/lib/dates'
import type { HomeCurrency } from '@/lib/types'
import { Sheet } from './Sheet'
import { Segmented, Toggle } from './ui'

/** Trip name, dates, total budget and home currency, edited in a bottom sheet to keep the page clean. */
export function TripSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { trip, destinations, saveTrip, changeHomeCurrency, showToast } = useAppState('trip', 'destinations', 'saveTrip', 'changeHomeCurrency', 'showToast')
  const t = useT()
  const [draft, setDraft] = useState({ name: trip.name, startDate: trip.startDate, endDate: trip.endDate, openEnded: !!trip.openEnded, totalBudget: String(trip.totalBudget || '') })
  useEffect(() => {
    if (open) setDraft({ name: trip.name, startDate: trip.startDate, endDate: trip.endDate, openEnded: !!trip.openEnded, totalBudget: String(trip.totalBudget || '') })
  }, [open, trip.name, trip.startDate, trip.endDate, trip.openEnded, trip.totalBudget])
  const home = trip.homeCurrency
  const days = spanDays(draft.startDate, draft.openEnded ? todayISO() : draft.endDate)
  const allocated = destinations.reduce((sum, d) => sum + destinationBudget(d), 0)
  const budget = Number(draft.totalBudget) || 0

  const save = async () => {
    if (!draft.openEnded && draft.endDate < draft.startDate) return showToast(t('End date must be after start'), 'error')
    await saveTrip({ name: draft.name.trim() || trip.name, startDate: draft.startDate, endDate: draft.openEnded ? draft.startDate : draft.endDate, openEnded: draft.openEnded, totalBudget: Math.max(0, budget) })
    showToast(t('Trip updated'), 'success')
    onClose()
  }

  return (
    <Sheet
      open={open} onClose={onClose} title={t('Trip settings')}
      footer={<button onClick={save} className="mb-3 w-full rounded-2xl bg-aurora py-3.5 font-extrabold text-on-accent">{t('Save trip')}</button>}
    >
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t('Trip name')}</span>
          <input className="field font-bold" dir="auto" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <div className={draft.openEnded ? '' : 'grid grid-cols-2 gap-2'}>
          <label className="block min-w-0"><span className="mb-1 block text-xs font-semibold text-muted">{t('Start')}</span><input type="date" className="field num" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} /></label>
          {!draft.openEnded && <label className="min-w-0"><span className="mb-1 block text-xs font-semibold text-muted">{t('End')}</span><input type="date" className="field num" value={draft.endDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} /></label>}
        </div>
        <div className="rounded-2xl bg-surface-2 px-3">
          <Toggle
            checked={draft.openEnded} onChange={(v) => setDraft({ ...draft, openEnded: v, endDate: v || draft.endDate > draft.startDate ? draft.endDate : addDays(todayISO(), 30) })}
            icon={<Infinity className="size-4" />} label={t('No return date')} hint={t('The trip keeps going until you set an end date')}
          />
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">{t('Total trip budget ({currency})', { currency: home })}</span>
          <input type="number" inputMode="decimal" placeholder="0" className="field num" value={draft.totalBudget} onChange={(e) => setDraft({ ...draft, totalBudget: e.target.value })} />
          <span className="num mt-1 block text-xs text-muted">
            {t(draft.openEnded ? '{n} days so far' : '{n} days', { n: days })}{budget > 0 && ` · ${t('{amount}/day', { amount: formatMoney(budget / days, home, { decimals: 0 }) })}`}
            {allocated > 0 && <span className={allocated > budget ? 'text-amber' : ''}> · {t('{amount} allocated to legs', { amount: formatMoney(allocated, home, { decimals: 0 }) })}</span>}
          </span>
        </label>
        <div>
          <span className="mb-1 block text-xs font-semibold text-muted">{t('Home currency')}</span>
          <Segmented<HomeCurrency>
            id="home-cur" value={home}
            onChange={async (v) => { await changeHomeCurrency(v); showToast(t('All amounts converted to {currency}', { currency: v }), 'success') }}
            options={[{ value: 'ILS', label: <span className="num">₪ ILS</span> }, { value: 'USD', label: <span className="num">$ USD</span> }]}
          />
        </div>
      </div>
    </Sheet>
  )
}
