'use client'

import { motion } from 'framer-motion'
import { Pencil, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { Flag } from '@/components/Flag'
import { PageSkeleton } from '@/components/ExpenseRow'
import { LinearGauge } from '@/components/Gauges'
import { usePaceLabel } from '@/components/PaceLabel'
import { DestinationEditor } from '@/components/DestinationEditor'
import { Segmented, SectionTitle } from '@/components/ui'
import { destinationBudget, STATUS_COLOR, summarize } from '@/lib/budget'
import { useApp, useT } from '@/lib/client/store'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { formatDay, spanDays, todayISO } from '@/lib/dates'
import type { Destination, HomeCurrency } from '@/lib/types'

export default function DestinationsPage() {
  const { ready, trip, destinations, expenses, saveTrip, changeHomeCurrency, deleteDestination, showToast } = useApp()
  const t = useT()
  const paceLabel = usePaceLabel()
  const [editing, setEditing] = useState<Destination | 'new' | null>(null)
  const [draft, setDraft] = useState({ name: trip.name, startDate: trip.startDate, endDate: trip.endDate, totalBudget: String(trip.totalBudget) })
  useEffect(() => setDraft({ name: trip.name, startDate: trip.startDate, endDate: trip.endDate, totalBudget: String(trip.totalBudget) }), [trip.name, trip.startDate, trip.endDate, trip.totalBudget])

  if (!ready) return <PageSkeleton />
  const home = trip.homeCurrency
  const today = todayISO()
  const allocated = destinations.reduce((s, d) => s + destinationBudget(d), 0)
  const tripSummary = summarize(trip, destinations, expenses, 'trip', today)
  const dirty = draft.name !== trip.name || draft.startDate !== trip.startDate || draft.endDate !== trip.endDate || Number(draft.totalBudget) !== trip.totalBudget

  const saveMaster = async () => {
    if (draft.endDate < draft.startDate) return showToast(t('End date must be after start'), 'error')
    await saveTrip({ name: draft.name.trim() || trip.name, startDate: draft.startDate, endDate: draft.endDate, totalBudget: Math.max(0, Number(draft.totalBudget) || 0) })
    showToast(t('Trip updated'), 'success')
  }

  return (
    <>
      <AppHeader title={t('Destinations')} subtitle={t('Master trip')} />
      <div className="px-4 pt-4">
        <div className="card space-y-3 p-4">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-muted">{t('Trip name')}</span>
            <input className="field text-lg font-bold" dir="auto" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label><span className="mb-1 block text-xs font-semibold text-muted">{t('Start')}</span><input type="date" className="field num" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value })} /></label>
            <label><span className="mb-1 block text-xs font-semibold text-muted">{t('End')}</span><input type="date" className="field num" value={draft.endDate} onChange={(e) => setDraft({ ...draft, endDate: e.target.value })} /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="mb-1 block text-xs font-semibold text-muted">{t('Total trip budget ({currency})', { currency: home })}</span>
              <input type="number" inputMode="decimal" className="field num" value={draft.totalBudget} onChange={(e) => setDraft({ ...draft, totalBudget: e.target.value })} />
            </label>
            <div>
              <span className="mb-1 block text-xs font-semibold text-muted">{t('Home currency')}</span>
              <Segmented<HomeCurrency> id="home-cur" value={home} onChange={async (v) => { await changeHomeCurrency(v); showToast(t('All amounts converted to {currency}', { currency: v }), 'success') }} options={[{ value: 'ILS', label: '₪ ILS' }, { value: 'USD', label: '$ USD' }]} />
            </div>
          </div>
          <div className="num flex flex-wrap justify-between gap-1 text-xs text-muted">
            <span>{t('{n} days', { n: spanDays(draft.startDate, draft.endDate) })} · {t('{amount}/day', { amount: formatMoney((Number(draft.totalBudget) || 0) / spanDays(draft.startDate, draft.endDate), home) })}</span>
            <span className={allocated > trip.totalBudget ? 'text-amber' : ''}>{t('{amount} allocated to legs', { amount: formatMoney(allocated, home) })}</span>
          </div>
          <div className="num rounded-xl bg-surface-2 px-3 py-2 text-xs">
            {t('Trip so far')}: <b>{formatMoney(tripSummary.spent, home)}</b> · {paceLabel(tripSummary).text} · {t('projected {amount}', { amount: formatMoney(tripSummary.projected, home) })}
          </div>
          {dirty && <button onClick={saveMaster} className="w-full rounded-2xl bg-aurora py-3 font-extrabold text-on-accent">{t('Save trip')}</button>}
        </div>

        <SectionTitle action={<button onClick={() => setEditing('new')} className="inline-flex items-center gap-1 text-xs font-semibold text-aurora"><Plus className="size-3.5" />{t('Add destination')}</button>}>{t('Timeline')}</SectionTitle>
        <div className="relative space-y-3 ps-5">
          <div className="absolute bottom-4 start-[7px] top-4 w-0.5 rounded bg-line-strong" />
          {destinations.map((d, i) => {
            const s = summarize(trip, destinations, expenses, d.id, today)
            const pace = paceLabel(s)
            const count = expenses.filter((e) => e.destinationId === d.id).length
            const endBalance = s.budget - s.projected
            const local = d.budgetInput && d.budgetInput.currency !== home ? d.budgetInput : null
            return (
              <motion.div key={d.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="relative">
                <span className={`absolute -start-5 top-5 size-4 rounded-full border-4 border-bg ${s.phase === 'active' ? 'animate-pulse' : ''}`} style={{ background: s.phase === 'upcoming' ? 'var(--surface-3)' : s.phase === 'active' ? '#19D3C5' : d.gradient[0] }} />
                <div className="card relative isolate overflow-hidden">
                  <span className="pointer-events-none absolute inset-0 -z-10" style={{ background: `linear-gradient(170deg, ${d.gradient[0]}26 0%, transparent 45%)` }} />
                  <div className="flex items-center gap-3 border-b border-line p-3.5 pt-4">
                    <span className="grid size-11 place-items-center rounded-xl bg-surface-2"><Flag d={d} size="md" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-semibold">
                        {d.name}
                        {s.phase === 'active' && <span className="rounded-full bg-aurora/12 px-2 py-0.5 text-[10px] font-semibold uppercase text-aurora">{t('Now')}</span>}
                      </div>
                      <div className="num text-xs text-muted">{formatDay(d.startDate)} – {formatDay(d.endDate)} · {t('{n} days', { n: s.totalDays })} · {currencyInfo(d.currency).symbol} {d.currency}</div>
                    </div>
                    <button onClick={() => setEditing(d)} className="grid size-9 place-items-center rounded-full bg-surface-2 text-muted hover:text-ink" aria-label={t('Edit')}><Pencil className="size-4" /></button>
                  </div>
                  <div className="p-3.5">
                    <div className="num flex justify-between text-sm">
                      <span className="font-semibold">{formatMoney(s.spent, home)} <span className="font-normal text-muted">{t('of {amount}', { amount: formatMoney(s.budget, home) })}</span></span>
                      <span className="text-xs text-muted">{t('{n} expenses', { n: count })}</span>
                    </div>
                    {local && <div className="num text-[11px] text-muted">{t('Budget')} {formatMoney(local.amount, local.currency)}{d.budgetMode === 'daily' ? t('/day') : ''}</div>}
                    <div className="mt-2"><LinearGauge progress={s.budget ? s.spent / s.budget : 0} color={STATUS_COLOR[s.status]} marker={s.totalDays ? s.elapsedDays / s.totalDays : undefined} /></div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <Metric label={t('Days left')} value={String(s.daysLeft)} />
                      <Metric label={t('Burn rate')} value={t('{amount}/day', { amount: formatMoney(s.avgDaily, home) })} sub={t('target {amount}', { amount: formatMoney(s.dailyTarget, home) })} />
                      <Metric label={s.phase === 'finished' ? t('Final balance') : t('Projected end')} value={formatMoney(endBalance, home, { sign: true })} tone={endBalance >= 0 ? 'text-aurora' : 'text-coral'} />
                    </div>
                    <div className="num mt-2.5 text-center text-xs font-semibold" style={{ color: STATUS_COLOR[pace.tone] }}>{pace.text}</div>
                  </div>
                </div>
              </motion.div>
            )
          })}
          {destinations.length === 0 && <div className="card p-6 text-center text-sm text-muted">{t('Add your first country leg — e.g. Thailand 🇹🇭')}</div>}
        </div>
      </div>

      <DestinationEditor
        key={editing === 'new' ? 'new' : editing?.id ?? 'none'}
        value={editing}
        onClose={() => setEditing(null)}
        onDelete={async (id) => { await deleteDestination(id); setEditing(null); showToast(t('Destination removed'), 'info') }}
      />
    </>
  )
}

function Metric({ label, value, sub, tone = '' }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-1.5 py-2">
      <div className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className={`num truncate text-sm font-extrabold ${tone}`}>{value}</div>
      {sub && <div className="num truncate text-[10px] text-faint">{sub}</div>}
    </div>
  )
}
