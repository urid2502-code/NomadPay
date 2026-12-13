'use client'

import { motion } from 'framer-motion'
import { Banknote, Map as MapIcon } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { CategoryIcon } from '@/components/CategoryIcon'
import { Skeleton } from '@/components/ExpenseRow'
import { Segmented, SectionTitle } from '@/components/ui'
import {
  categoryBreakdown, costOf, dailySeries, destinationDailyTarget, expensesInScope, live, paymentBreakdown, summarize,
} from '@/lib/budget'
import { PAYMENT_METHODS } from '@/lib/categories'
import { useCategories } from '@/lib/client/hooks'
import { useAppState, useT } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'

const ExpenseMap = dynamic(() => import('@/components/ExpenseMap'), { ssr: false, loading: () => <Skeleton className="h-72 w-full" /> })

const METHOD_COLORS: Record<string, string> = { apple_pay: '#7C5CFF', cash: '#22C55E', card: '#0A84FF', wise_revolut: '#FF3B8D', transfer: '#F7C531' }
const TAG_COLORS = ['#0A84FF', '#FF3B8D', '#22C55E', '#FF8A1F', '#C454F5', '#14C8B4']
const barFill = (c: string) => `linear-gradient(90deg, color-mix(in srgb, ${c} 65%, white), ${c})`

/** Vertical gradient defs shared by the bar charts. */
const GradientDefs = ({ items }: { items: [string, string, string][] }) => (
  <defs>
    {items.map(([id, top, bottom]) => (
      <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={top} />
        <stop offset="100%" stopColor={bottom} />
      </linearGradient>
    ))}
  </defs>
)

function ChartTooltip({ active, payload, label, home }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; fill?: string }[]; label?: string; home: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-xl">
      {label && <div className="mb-1 font-semibold">{/^\d{4}-/.test(label) ? formatDay(label) : label}</div>}
      {payload.filter((p) => (p.value ?? 0) > 0).map((p) => (
        <div key={p.name} className="num flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: p.color ?? p.fill }} />
          <span className="text-muted">{p.name}</span>
          <span className="ms-auto ps-3 font-semibold">{formatMoney(p.value ?? 0, home)}</span>
        </div>
      ))}
    </div>
  )
}

export function StatsView() {
  const { trip, destinations, expenses, scope } = useAppState('trip', 'destinations', 'expenses', 'scope')
  const t = useT()
  const cats = useCategories()
  const [mode, setMode] = useState<'all' | 'daily'>('daily')
  const [countryView, setCountryView] = useState<'total' | 'avg'>('total')
  const home = trip.homeCurrency
  const me = trip.meId
  const today = todayISO()

  const scoped = useMemo(() => expensesInScope(expenses, scope), [expenses, scope])
  const summary = useMemo(() => summarize(trip, destinations, expenses, scope, today), [trip, destinations, expenses, scope, today])
  const breakdown = useMemo(() => categoryBreakdown(scoped, mode === 'all', me), [scoped, mode, me])
  const catTotal = breakdown.reduce((s, c) => s + c.value, 0)
  const daily = useMemo(() => {
    const dest = destinations.find((d) => d.id === scope)
    return dailySeries(scoped, summary.startDate, summary.endDate, dest ? destinationDailyTarget(dest) : summary.dailyTarget, today, me)
  }, [scoped, summary, destinations, scope, today, me])

  const topCats = useMemo(() => categoryBreakdown(live(expenses), false, me).slice(0, 5).map((c) => c.category), [expenses, me])
  const byDest = useMemo(() => destinations.map((d) => {
    const s = summarize(trip, destinations, expenses, d.id, today)
    const row: Record<string, string | number> = { id: d.id, color: d.gradient?.[0] ?? '#0A84FF', name: d.name, avg: Math.round(s.avgDaily), target: Math.round(s.dailyTarget), budget: Math.round(s.budget) }
    let other = 0
    for (const e of live(expenses)) {
      if (e.destinationId !== d.id || e.excludeFromBudget) continue
      const v = costOf(e, me)
      if (topCats.includes(e.category)) row[e.category] = Math.round(((row[e.category] as number) ?? 0) + v)
      else other += v
    }
    row.other_rest = Math.round(other)
    return row
  }), [trip, destinations, expenses, today, topCats, me])

  const methods = useMemo(() => {
    const m = paymentBreakdown(scoped, me)
    return PAYMENT_METHODS.map((p) => ({ id: p.id, name: t(p.label), value: Math.round(m.get(p.id) ?? 0) })).filter((x) => x.value > 0)
  }, [scoped, me, t])
  const methodTotal = methods.reduce((s, m) => s + m.value, 0)
  const cash = methods.find((m) => m.id === 'cash')?.value ?? 0
  const cashShare = methodTotal ? cash / methodTotal : 0
  const cashPerDay = summary.elapsedDays ? cash / summary.elapsedDays : 0

  const tags = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of scoped) for (const x of e.tags) map.set(x, (map.get(x) ?? 0) + costOf(e, me))
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  }, [scoped, me])

  const axis = { stroke: 'var(--faint)', fontSize: 10, tickLine: false, axisLine: false }

  return (
    <div>
      {/* Category donut + ranked list */}
      <div className="card p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold">{t('Spending by category')}</h3>
          <div className="w-40"><Segmented id="cat-mode" value={mode} onChange={setMode} options={[{ value: 'daily', label: t('Daily') }, { value: 'all', label: t('All') }]} /></div>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <div className="relative size-40 shrink-0" dir="ltr">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={breakdown} dataKey="value" nameKey="category" innerRadius="66%" outerRadius="100%" paddingAngle={3} stroke="none" cornerRadius={6} animationDuration={700}>
                  {breakdown.map((c) => <Cell key={c.category} fill={cats.meta(c.category).color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted">{t('Total')}</div>
                <div className="num text-lg font-extrabold">{formatMoney(catTotal, home, { compact: true })}</div>
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            {breakdown.slice(0, 6).map((c) => (
              <div key={c.category} className="flex items-center gap-2 text-xs">
                <span className="size-2 shrink-0 rounded-full" style={{ background: cats.meta(c.category).color }} />
                <span className="truncate">{cats.meta(c.category).label}</span>
                <span className="num ms-auto font-semibold">{Math.round((c.value / Math.max(1, catTotal)) * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-3 space-y-1">
          {breakdown.slice(0, 5).map((c, i) => (
            <div key={c.category} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
              <span className="num w-4 text-center text-xs font-bold text-faint">{i + 1}</span>
              <CategoryIcon id={c.category} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between text-sm"><span className="font-semibold">{cats.meta(c.category).label}</span><span className="num font-semibold">{formatMoney(c.value, home)}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <motion.div className="h-full rounded-full" style={{ background: barFill(cats.meta(c.category).color) }} initial={{ width: 0 }} animate={{ width: `${(c.value / Math.max(1, breakdown[0].value)) * 100}%` }} transition={{ delay: i * 0.05, type: 'spring', stiffness: 90, damping: 18 }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Daily burn timeline */}
      <div className="card mt-3 p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="font-bold">{t('Daily burn timeline')}</h3>
          <span className="num text-xs text-muted">{t('avg {avg} / target {target}', { avg: formatMoney(summary.avgDaily, home), target: formatMoney(summary.dailyTarget, home) })}</span>
        </div>
        <div className="mt-3 h-52" dir="ltr">
          {daily.length ? (
            <ResponsiveContainer>
              <ComposedChart data={daily} margin={{ left: -4, right: 4, top: 4 }}>
                <GradientDefs items={[['gSpent', '#38BDF8', '#0A84FF'], ['gOver', '#FF8A1F', '#FF453A']]} />
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="date" {...axis} tickFormatter={(d: string) => formatDay(d, { day: 'numeric' })} minTickGap={12} />
                <YAxis {...axis} width={54} tickFormatter={(v: number) => formatMoney(v, home, { compact: true })} />
                <Tooltip content={<ChartTooltip home={home} />} cursor={{ fill: 'var(--line)' }} />
                <Bar dataKey="spent" name={t('Spent')} radius={[5, 5, 0, 0]} animationDuration={700}>
                  {daily.map((d) => <Cell key={d.date} fill={d.spent > d.target ? 'url(#gOver)' : 'url(#gSpent)'} fillOpacity={d.date === today ? 1 : 0.8} />)}
                </Bar>
                <Line dataKey="target" name={t('Target')} stroke="#F7C531" strokeDasharray="5 4" dot={false} strokeWidth={2} type="stepAfter" />
              </ComposedChart>
            </ResponsiveContainer>
          ) : <div className="grid h-full place-items-center text-sm text-muted">{t('Starts {date}', { date: formatDay(summary.startDate) })}</div>}
        </div>
      </div>

      {/* Country comparison */}
      <div className="card mt-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold">{t('By destination')}</h3>
          <div className="w-44"><Segmented id="country-view" value={countryView} onChange={setCountryView} options={[{ value: 'total', label: t('Total') }, { value: 'avg', label: t('Daily avg') }]} /></div>
        </div>
        <div className="mt-3 h-56" dir="ltr">
          <ResponsiveContainer>
            {countryView === 'total' ? (
              <BarChart data={byDest} margin={{ left: -4, right: 4, top: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="name" {...axis} fontSize={11} />
                <YAxis {...axis} width={54} tickFormatter={(v: number) => formatMoney(v, home, { compact: true })} />
                <Tooltip content={<ChartTooltip home={home} />} cursor={{ fill: 'var(--line)' }} />
                {topCats.map((c, i) => (
                  <Bar key={c} dataKey={c} stackId="s" name={cats.meta(c).label} fill={cats.meta(c).color} radius={i === topCats.length - 1 ? [0, 0, 0, 0] : undefined} animationDuration={800} />
                ))}
                <Bar dataKey="other_rest" stackId="s" name={t('Other')} fill="#636366" radius={[6, 6, 0, 0]} />
              </BarChart>
            ) : (
              <BarChart data={byDest} margin={{ left: -4, right: 4, top: 4 }} barGap={4}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="name" {...axis} fontSize={11} />
                <YAxis {...axis} width={54} tickFormatter={(v: number) => formatMoney(v, home, { compact: true })} />
                <Tooltip content={<ChartTooltip home={home} />} cursor={{ fill: 'var(--line)' }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="target" name={t('Target')} fill="#F7C531" fillOpacity={0.35} radius={[6, 6, 0, 0]} />
                <Bar dataKey="avg" name={t('Avg daily')} fill="#0A84FF" radius={[6, 6, 0, 0]} animationDuration={800}>
                  {byDest.map((d) => <Cell key={d.id as string} fill={d.color as string} />)}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Payment methods */}
      <div className="card mt-3 p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="font-bold">{t('Cash vs card')}</h3>
          <span className="num text-xs text-muted">{t('{cash}% cash · {card}% card', { cash: Math.round(cashShare * 100), card: Math.round((1 - cashShare) * 100) })}</span>
        </div>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full">
          {methods.map((m) => (
            <motion.div key={m.id} initial={{ width: 0 }} animate={{ width: `${(m.value / Math.max(1, methodTotal)) * 100}%` }} transition={{ type: 'spring', stiffness: 80, damping: 18 }} style={{ background: METHOD_COLORS[m.id] }} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {methods.map((m) => (
            <div key={m.id} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: METHOD_COLORS[m.id] }} />
              <span className="truncate">{m.name}</span>
              <span className="num ms-auto font-semibold">{formatMoney(m.value, home, { compact: true })}</span>
            </div>
          ))}
        </div>
        {cashPerDay > 0 && summary.daysLeft > 0 && (
          <div className="num mt-3 flex items-center gap-2 rounded-xl bg-aurora/10 px-3 py-2 text-xs text-aurora">
            <Banknote className="size-4 shrink-0" />
            {t('ATM planner: ~{amount} cash/day → withdraw ~{week} per week', { amount: formatMoney(cashPerDay, home), week: formatMoney(cashPerDay * 7, home) })}
          </div>
        )}
      </div>

      {tags.length > 0 && (
        <>
          <SectionTitle>{t('Top tags')}</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {tags.map(([x, v], i) => (
              <span key={x} className="num rounded-full px-3 py-1.5 text-xs font-semibold" style={{ background: `${TAG_COLORS[i % TAG_COLORS.length]}22`, color: TAG_COLORS[i % TAG_COLORS.length] }}><span dir="ltr">{x}</span> · {formatMoney(v, home)}</span>
            ))}
          </div>
        </>
      )}

      <SectionTitle><span className="inline-flex items-center gap-1.5"><MapIcon className="size-3.5" />{t('Expense map')}</span></SectionTitle>
      <div className="card overflow-hidden p-1.5">
        <ExpenseMap expenses={scoped} home={home} />
      </div>
    </div>
  )
}
