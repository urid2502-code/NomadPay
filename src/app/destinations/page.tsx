'use client'

import { motion } from 'framer-motion'
import { CalendarDays, Infinity, MapPin, Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { flagBackground } from '@/components/DestinationCarousel'
import { DestinationEditor } from '@/components/DestinationEditor'
import { PageSkeleton } from '@/components/ExpenseRow'
import { Flag } from '@/components/Flag'
import { LinearGauge } from '@/components/Gauges'
import { usePaceLabel } from '@/components/PaceLabel'
import { Sheet } from '@/components/Sheet'
import { Segmented, SectionTitle, Toggle } from '@/components/ui'
import { destinationBudget, STATUS_COLOR, summarize } from '@/lib/budget'
import { useApp, useT } from '@/lib/client/store'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { addDays, formatDay, spanDays, todayISO } from '@/lib/dates'
import type { Destination, HomeCurrency } from '@/lib/types'

export default function DestinationsPage() {
  const { ready, trip, destinations, expenses, deleteDestination, showToast } = useApp()
  const t = useT()
  const paceLabel = usePaceLabel()
  const [editing, setEditing] = useState<Destination | 'new' | null>(null)
  const [tripOpen, setTripOpen] = useState(false)

  if (!ready) return <PageSkeleton />
  const home = trip.homeCurrency
  const s = summarize(trip, destinations, expenses, 'trip', todayISO())
  const pace = paceLabel(s)
  const days = spanDays(trip.startDate, trip.endDate)
  // Newest leg first, like the country menu.
  const legs = [...destinations].sort((a, b) => b.startDate.localeCompare(a.startDate))

  return (
    <>
      <AppHeader title={t('Trips')} subtitle={trip.name} />
      <div className="px-4 pt-3">
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#0A7075] via-[#05484A] to-[#031716] p-4 text-white shadow-lg">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-xl font-extrabold tracking-tight" dir="auto">{trip.name}</div>
              <div className="num mt-0.5 flex items-center gap-1.5 text-xs text-white/70">
                <CalendarDays className="size-3.5" />{formatDay(trip.startDate)} – {trip.openEnded ? t('No return date') : formatDay(trip.endDate)} · {t(trip.openEnded ? '{n} days so far' : '{n} days', { n: trip.openEnded ? spanDays(trip.startDate, todayISO()) : days })}
              </div>
            </div>
            <button onClick={() => setTripOpen(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold active:bg-white/25">
              <Pencil className="size-3.5" />{t('Edit')}
            </button>
          </div>

          {trip.totalBudget > 0 ? (
            <>
              <div className="num mt-4 flex items-end justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">{t('Spent')}</div>
                  <div className="text-2xl font-extrabold">{formatMoney(s.spent, home, { decimals: 0 })}</div>
                </div>
                <div className="text-end">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-white/60">{t('Remaining')}</div>
                  <div className={`text-lg font-bold ${s.remaining < 0 ? 'text-[#FF8A85]' : ''}`}>{formatMoney(s.remaining, home, { decimals: 0 })}</div>
                </div>
              </div>
              <div className="mt-2"><LinearGauge progress={s.budget ? s.spent / s.budget : 0} color={STATUS_COLOR[s.status]} marker={s.totalDays ? s.elapsedDays / s.totalDays : undefined} /></div>
              <div className="num mt-2 flex justify-between gap-2 text-[11px] text-white/70">
                <span>{t('of {amount}', { amount: formatMoney(trip.totalBudget, home, { decimals: 0 }) })}</span>
                {pace.text && <span style={{ color: STATUS_COLOR[pace.tone] }} className="font-semibold">{pace.text}</span>}
              </div>
            </>
          ) : (
            <button onClick={() => setTripOpen(true)} className="mt-4 w-full rounded-2xl border border-dashed border-white/30 py-3 text-sm font-semibold text-white/85">
              {t('Set a total budget')}
            </button>
          )}
        </div>

        <SectionTitle>{t('Destinations')}{legs.length > 0 && <span className="text-faint"> · {legs.length}</span>}</SectionTitle>
        <div className="space-y-3">
          {legs.map((d, i) => <LegCard key={d.id} d={d} index={i} onEdit={() => setEditing(d)} />)}
          {legs.length === 0 && (
            <div className="card flex flex-col items-center px-6 py-8 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-aurora/10 text-aurora"><MapPin className="size-7" /></span>
              <div className="mt-3 font-bold">{t('Where are you going?')}</div>
              <div className="mt-1 text-sm text-muted">{t('Add each country of the trip with its dates, currency and budget.')}</div>
            </div>
          )}
          <motion.button whileTap={{ scale: 0.98 }} onClick={() => setEditing('new')} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong py-4 text-sm font-bold text-aurora">
            <Plus className="size-4" />{t('Add destination')}
          </motion.button>
        </div>
      </div>

      <TripSheet open={tripOpen} onClose={() => setTripOpen(false)} />
      <DestinationEditor
        key={editing === 'new' ? 'new' : editing?.id ?? 'none'}
        value={editing}
        onClose={() => setEditing(null)}
        onDelete={async (id) => { await deleteDestination(id); setEditing(null); showToast(t('Destination removed'), 'info') }}
      />
    </>
  )
}

function LegCard({ d, index, onEdit }: { d: Destination; index: number; onEdit: () => void }) {
  const { trip, destinations, expenses } = useApp()
  const t = useT()
  const paceLabel = usePaceLabel()
  const home = trip.homeCurrency
  const s = summarize(trip, destinations, expenses, d.id, todayISO())
  const pace = paceLabel(s)
  const count = expenses.filter((e) => e.destinationId === d.id).length
  const endBalance = s.budget - s.projected
  const local = d.budgetInput && d.budgetInput.currency !== home ? d.budgetInput : null

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 6) * 0.04, duration: 0.24, ease: 'easeOut' }} className="card overflow-hidden">
      <button onClick={onEdit} className="flex w-full items-center gap-3 p-3.5 text-start text-white" style={{ background: flagBackground(d) }}>
        <Flag d={d} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-base font-extrabold">{d.name}</span>
            {s.phase === 'active' && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase">{t('Now')}</span>}
          </div>
          <div className="num truncate text-xs text-white/75">{formatDay(d.startDate)} – {formatDay(d.endDate)} · {t('{n} days', { n: s.totalDays })} · {currencyInfo(d.currency).symbol}</div>
        </div>
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/15"><Pencil className="size-3.5" /></span>
      </button>

      <div className="p-3.5">
        <div className="num flex items-baseline justify-between gap-2">
          <span className="text-lg font-extrabold">{formatMoney(s.spent, home, { decimals: 0 })}</span>
          <span className="truncate text-xs text-muted">{t('of {amount}', { amount: formatMoney(s.budget, home, { decimals: 0 }) })}{local && ` · ${formatMoney(local.amount, local.currency, { compact: true })}${d.budgetMode === 'daily' ? t('/day') : ''}`}</span>
        </div>
        <div className="mt-2"><LinearGauge progress={s.budget ? s.spent / s.budget : 0} color={STATUS_COLOR[s.status]} marker={s.totalDays ? s.elapsedDays / s.totalDays : undefined} /></div>
        <div className="mt-3 grid grid-cols-3 divide-x divide-line rounded-xl bg-surface-2 py-2 text-center rtl:divide-x-reverse">
          <Metric label={t('Days left')} value={String(s.daysLeft)} />
          <Metric label={t('Per day')} value={formatMoney(s.avgDaily, home, { decimals: 0 })} />
          <Metric label={s.phase === 'finished' ? t('Final') : t('At the end')} value={formatMoney(endBalance, home, { sign: true, decimals: 0 })} tone={endBalance >= 0 ? 'text-aurora' : 'text-coral'} />
        </div>
        <div className="num mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold" style={{ color: STATUS_COLOR[pace.tone] }}>{pace.text}</span>
          <span className="text-muted">{t('{n} expenses', { n: count })}</span>
        </div>
      </div>
    </motion.div>
  )
}

function Metric({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0 px-1">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className={`num mt-0.5 text-[15px] font-extrabold ${tone}`}>{value}</div>
    </div>
  )
}

/** Trip name, dates, total budget and home currency, edited in a bottom sheet to keep the page clean. */
function TripSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { trip, destinations, saveTrip, changeHomeCurrency, showToast } = useApp()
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
            options={[{ value: 'ILS', label: '₪ ILS' }, { value: 'USD', label: '$ USD' }]}
          />
        </div>
      </div>
    </Sheet>
  )
}
