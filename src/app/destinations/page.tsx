'use client'

import { motion, Reorder, useDragControls } from 'framer-motion'
import { CalendarDays, GripVertical, Infinity, MapPin, Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { flagBackground } from '@/components/DestinationCarousel'
import { DestinationEditor } from '@/components/DestinationEditor'
import { PageSkeleton } from '@/components/ExpenseRow'
import { Flag } from '@/components/Flag'
import { LinearGauge } from '@/components/Gauges'
import { usePaceLabel } from '@/components/PaceLabel'
import { TripSheet } from '@/components/TripSheet'
import { Segmented, SectionTitle, Toggle } from '@/components/ui'
import { destinationBudget, STATUS_COLOR, summarize } from '@/lib/budget'
import { useAppState, useT } from '@/lib/client/store'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { addDays, formatDay, spanDays, todayISO } from '@/lib/dates'
import { orderedLegs } from '@/lib/legOrder'
import type { Destination, HomeCurrency } from '@/lib/types'

export default function DestinationsPage() {
  const { ready, trip, destinations, expenses, deleteDestination, reorderDestinations, showToast } = useAppState('ready', 'trip', 'destinations', 'expenses', 'deleteDestination', 'reorderDestinations', 'showToast')
  const t = useT()
  const paceLabel = usePaceLabel()
  const [editing, setEditing] = useState<Destination | 'new' | null>(null)
  const [tripOpen, setTripOpen] = useState(false)
  // Order while a card is being dragged; saved (and cleared) when it is dropped.
  const [draft, setDraft] = useState<string[] | null>(null)

  if (!ready) return <PageSkeleton />
  const home = trip.homeCurrency
  const s = summarize(trip, destinations, expenses, 'trip', todayISO())
  const pace = paceLabel(s)
  const days = spanDays(trip.startDate, trip.endDate)
  // The user's own order once they have dragged the list; newest leg first until then, like the country menu.
  const legs = orderedLegs(destinations)
  const byId = new Map(legs.map((d) => [d.id, d]))
  const ids = draft ? [...draft.filter((id) => byId.has(id)), ...legs.filter((d) => !draft.includes(d.id)).map((d) => d.id)] : legs.map((d) => d.id)
  const drop = async () => {
    if (!draft) return
    await reorderDestinations(ids)
    setDraft(null)
  }

  return (
    <>
      <AppHeader page={t('Trips')} />
      <div className="px-4 pt-3">
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[var(--lg-dark)] via-[var(--lg-deep)] to-[var(--lg-ink)] p-4 text-white shadow-lg">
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
          <Reorder.Group as="div" axis="y" values={ids} onReorder={setDraft} className="space-y-3">
            {ids.map((id, i) => {
              const d = byId.get(id)!
              return <LegItem key={id} d={d} index={i} draggable={ids.length > 1} onEdit={() => setEditing(d)} onDrop={drop} />
            })}
          </Reorder.Group>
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

/** One draggable card. Dragging starts only from the grip, so scrolling the list still works on a phone. */
function LegItem({ d, index, draggable, onEdit, onDrop }: { d: Destination; index: number; draggable: boolean; onEdit: () => void; onDrop: () => void }) {
  const controls = useDragControls()
  const t = useT()
  return (
    <Reorder.Item
      as="div" value={d.id} dragListener={false} dragControls={controls} onDragEnd={onDrop}
      className="relative rounded-[22px]"
      whileDrag={{ scale: 1.03, zIndex: 10, boxShadow: '0 18px 40px rgba(0,0,0,0.35)' }}
    >
      <LegCard d={d} index={index} onEdit={onEdit} grip={draggable ? (
        <span
          onPointerDown={(e) => { e.preventDefault(); controls.start(e) }}
          role="button" aria-label={t('Drag to reorder')}
          className="grid w-10 shrink-0 cursor-grab touch-none place-items-center self-stretch text-white/70 active:cursor-grabbing active:text-white"
        >
          <GripVertical className="size-5" />
        </span>
      ) : null} />
    </Reorder.Item>
  )
}

function LegCard({ d, index, onEdit, grip }: { d: Destination; index: number; onEdit: () => void; grip?: React.ReactNode }) {
  const { trip, destinations, expenses } = useAppState('trip', 'destinations', 'expenses')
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
      <div className="flex items-stretch" style={{ background: flagBackground(d) }}>
      {grip}
      <button onClick={onEdit} className={`flex min-w-0 flex-1 items-center gap-3 p-3.5 text-start text-white ${grip ? 'ps-0' : ''}`}>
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
      </div>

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
