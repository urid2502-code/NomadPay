'use client'

import { motion } from 'framer-motion'
import { ArrowRight, CalendarClock, ClipboardPaste, Smartphone, TrendingUp, Users, Wallet } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AppHeader, ScopeSwitcher } from '@/components/AppHeader'
import { ExpenseRow, PageSkeleton } from '@/components/ExpenseRow'
import { AnimatedMoney, LinearGauge, RadialGauge } from '@/components/Gauges'
import { Flag } from '@/components/Flag'
import { Wordmark } from '@/components/Logo'
import { usePaceLabel } from '@/components/PaceLabel'
import { ShortcutGuideSheet } from '@/components/ShortcutGuide'
import { SmartImportSheet } from '@/components/SmartImport'
import { SectionTitle } from '@/components/ui'
import { currentDestination, dailyTotals, destinationBudget, expensesInScope, lastNDays, STATUS_COLOR, summarize } from '@/lib/budget'
import { useApp, useT } from '@/lib/client/store'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import { computeBalances, simplifyDebts } from '@/lib/split'

/** Gauge/pill colours that read well on the deep-teal hero card. */
const HERO_TONE = { good: '#2DF5E0', idle: '#9EE7F5', caution: '#FFC857', over: '#FF8A85' } as const

export default function HomePage() {
  const { ready, trip, destinations, expenses, settlements, scope, setScope, openSheet } = useApp()
  const t = useT()
  const paceLabel = usePaceLabel()
  const [importOpen, setImportOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const today = todayISO()
  const home = trip.homeCurrency

  useEffect(() => {
    if (!ready) return
    if (new URLSearchParams(window.location.search).get('add') === '1') {
      openSheet()
      window.history.replaceState(null, '', '/')
    }
  }, [ready, openSheet])

  const summary = useMemo(() => summarize(trip, destinations, expenses, scope, today), [trip, destinations, expenses, scope, today])
  const scoped = useMemo(() => expensesInScope(expenses, scope), [expenses, scope])
  const week = useMemo(() => {
    const daily = dailyTotals(scoped, trip.meId)
    return lastNDays(7, today).map((d) => ({ date: d, value: daily.get(d) ?? 0 }))
  }, [scoped, today, trip.meId])
  const balances = useMemo(() => computeBalances(trip.people, expenses, settlements), [trip.people, expenses, settlements])
  const transfers = useMemo(() => simplifyDebts(balances), [balances])
  const active = useMemo(() => currentDestination(destinations, today), [destinations, today])

  if (!ready) return <PageSkeleton />

  const dest = destinations.find((d) => d.id === scope)
  const pace = paceLabel(summary)
  const heroTone = HERO_TONE[pace.tone]
  const paceColor = STATUS_COLOR[pace.tone]
  const spentRatio = summary.budget ? summary.spent / summary.budget : 0
  const elapsedRatio = summary.totalDays ? summary.elapsedDays / summary.totalDays : 0
  const todayRatio = summary.todayAllowance > 0 ? Math.min(1, summary.todaySpent / summary.todayAllowance) : 0
  const weekMax = Math.max(summary.dailyTarget, ...week.map((w) => w.value), 1)
  const myBalance = balances.get(trip.meId) ?? 0
  const activeSummary = active ? summarize(trip, destinations, expenses, active.id, today) : null

  return (
    <>
      <AppHeader title={<Wordmark />}>
        <ScopeSwitcher />
      </AppHeader>

      <div className="px-4 pt-4">
        {/* Hero: remaining budget + pace arc */}
        <motion.section
          key={scope}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
          className="relative overflow-hidden rounded-[26px] border border-[#2DF5E0]/15 p-5 text-[#E6F0F1] shadow-[0_18px_50px_-24px_rgba(25,211,197,0.55)]"
          style={{ background: 'linear-gradient(135deg, #0A7075 0%, #0C969C 42%, #2F7FD6 78%, #6B5BD6 100%)' }}
        >
          <div className="pointer-events-none absolute -end-20 -top-24 size-64 rounded-full bg-[#2DF5E0]/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -start-16 size-56 rounded-full bg-[#C77DFF]/30 blur-3xl" />
          <div className="relative flex items-center justify-between text-[12px] font-medium text-[#BFE3E5]/80">
            <span className="truncate">{dest ? <span className="inline-flex items-center gap-1.5"><Flag d={dest} size="sm" />{dest.name}</span> : t('Total trip')}</span>
            <span className="num">{summary.phase === 'upcoming' ? t('Upcoming') : t('Day {n} of {total}', { n: summary.elapsedDays, total: summary.totalDays })}</span>
          </div>
          <div className="relative mt-3 flex items-center gap-5">
            <RadialGauge progress={spentRatio} marker={summary.phase === 'active' ? elapsedRatio : undefined} color={heroTone} track="rgba(230,240,241,0.14)" size={124} stroke={10}>
              <div>
                <div className="num text-[22px] font-bold">{Math.round(spentRatio * 100)}%</div>
                <div className="text-[10px] font-medium text-[#BFE3E5]/70">{t('Spent')}</div>
              </div>
            </RadialGauge>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-[#BFE3E5]/75">{t('Remaining')}</div>
              <AnimatedMoney value={summary.remaining} currency={home} className="block text-[30px] font-bold leading-tight tracking-tight text-white" />
              <div className="num mt-0.5 text-xs text-[#BFE3E5]/75">{t('{spent} of {budget}', { spent: formatMoney(summary.spent, home), budget: formatMoney(summary.budget, home) })}</div>
              {dest?.budgetInput && dest.budgetInput.currency !== home && (
                <div className="num text-[11px] text-[#BFE3E5]/60">{t('Budget')} {formatMoney(dest.budgetInput.amount, dest.budgetInput.currency)}</div>
              )}
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-1 text-[11px] font-semibold" style={{ color: heroTone }}>
                <span className="size-1.5 rounded-full" style={{ background: heroTone }} />
                <span className="num">{pace.text}</span>
              </div>
            </div>
          </div>
          <div className="num relative mt-4 flex justify-between border-t border-white/10 pt-3 text-[11px] text-[#BFE3E5]/70">
            <span>{formatDay(summary.startDate)} → {formatDay(summary.endDate)}</span>
            <span>{t('{n}% of days', { n: Math.round(elapsedRatio * 100) })}</span>
          </div>
        </motion.section>

        {/* Quick summary */}
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          <Stat icon={<CalendarClock className="size-3.5" />} color="#FFA94D" label={t('Spent today')} value={formatMoney(summary.todaySpent, home)} />
          <Stat icon={<Wallet className="size-3.5" />} color="#2DF5E0" label={t('Remaining')} value={formatMoney(summary.remaining, home, { compact: true })} tone={summary.remaining < 0 ? STATUS_COLOR.over : undefined} />
          <Stat icon={<TrendingUp className="size-3.5" />} color="#C77DFF" label={t('Avg daily')} value={formatMoney(summary.avgDaily, home)} tone={pace.tone === 'over' ? STATUS_COLOR.over : undefined} />
        </div>

        {/* Active destination */}
        {scope === 'trip' && active && activeSummary && (
          <button onClick={() => setScope(active.id)} className="card mt-3 flex w-full items-center gap-3 p-3 text-start">
            <span className="grid size-10 place-items-center rounded-xl bg-surface-2"><Flag d={active} size="md" /></span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                {activeSummary.phase === 'active' && <span className="size-1.5 rounded-full bg-aurora" />}
                {activeSummary.phase === 'active' ? t('Now in {place}', { place: active.name }) : t('Next: {place}', { place: active.name })}
              </span>
              <span className="num block truncate text-xs text-muted">
                {activeSummary.phase === 'active' ? t('Day {n} of {total}', { n: activeSummary.elapsedDays, total: activeSummary.totalDays }) : formatDay(active.startDate)} · {currencyInfo(active.currency).symbol} {active.currency} · {t('{n} days left', { n: activeSummary.daysLeft })}
              </span>
            </span>
            <ArrowRight className="flip-rtl size-4 text-faint" />
          </button>
        )}

        {/* Today */}
        {summary.phase === 'active' && (
          <div className="card mt-3 p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">{t('Today’s burn')}</span>
              <span className="num text-xs text-muted">
                {summary.todayLeft >= 0
                  ? t('{amount} left today', { amount: formatMoney(summary.todayLeft, home) })
                  : t('{amount} over today', { amount: formatMoney(-summary.todayLeft, home) })}
              </span>
            </div>
            <div className="mt-2.5">
              <LinearGauge progress={todayRatio} color={summary.todayLeft >= 0 ? STATUS_COLOR.good : STATUS_COLOR.over} height={8} />
            </div>
            <div className="num mt-1.5 flex justify-between text-[11px] text-faint">
              <span>{formatMoney(summary.todaySpent, home)}</span>
              <span>{t('allowance {amount}', { amount: formatMoney(summary.todayAllowance, home) })}</span>
            </div>
          </div>
        )}

        {/* Last 7 days */}
        <div className="card mt-3 p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold">{t('Last 7 days')}</div>
            <div className="num text-xs text-muted">{t('daily target {amount}', { amount: formatMoney(summary.dailyTarget, home) })}</div>
          </div>
          <div className="relative mt-3 flex h-24 items-end gap-2" dir="ltr">
            <div className="absolute inset-x-0 border-t border-dashed border-line-strong" style={{ bottom: `${(summary.dailyTarget / weekMax) * 100}%` }} />
            {week.map((w, i) => (
              <div key={w.date} className="flex h-full flex-1 flex-col items-center justify-end">
                <motion.div
                  className="w-full rounded-md"
                  style={{ background: w.value > summary.dailyTarget ? `linear-gradient(180deg, ${STATUS_COLOR.over}, ${STATUS_COLOR.over}66)` : 'linear-gradient(180deg, var(--neon), color-mix(in srgb, var(--accent) 40%, transparent))', opacity: w.date === today ? 1 : 0.75, boxShadow: w.date === today ? '0 0 14px -2px var(--glow)' : undefined }}
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(3, (w.value / weekMax) * 100)}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 20, delay: i * 0.03 }}
                  title={`${formatDay(w.date)}: ${formatMoney(w.value, home)}`}
                />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-2" dir="ltr">
            {week.map((w) => (
              <div key={w.date} className={`flex-1 text-center text-[10px] font-medium ${w.date === today ? 'text-ink' : 'text-faint'}`}>
                {formatDay(w.date, { weekday: 'narrow' })}
              </div>
            ))}
          </div>
        </div>

        {/* Quick actions */}
        <div className="mt-3 grid grid-cols-2 gap-3">
          <QuickAction onClick={() => setImportOpen(true)} icon={<ClipboardPaste className="size-[18px]" />} title={t('Smart import')} sub={t('SMS, screenshot, receipt')} />
          <QuickAction onClick={() => setGuideOpen(true)} icon={<Smartphone className="size-[18px]" />} title={t('Apple Pay auto-log')} sub={t('iOS Shortcut setup')} tone="violet" />
        </div>

        {transfers.length > 0 && (
          <Link href="/stats?tab=peers" className="card mt-3 flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-orange/30 to-pink/20 text-orange"><Users className="size-[18px]" /></div>
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold">{t('Who owes whom')} · <span className="num" style={{ color: myBalance >= 0 ? STATUS_COLOR.good : STATUS_COLOR.over }}>{formatMoney(myBalance, home, { sign: true })}</span></div>
              <div className="num truncate text-xs text-muted">
                {transfers.slice(0, 2).map((x) => `${trip.people.find((p) => p.id === x.from)?.name} → ${trip.people.find((p) => p.id === x.to)?.name} ${formatMoney(x.amount, home)}`).join(' · ')}
              </div>
            </div>
            <ArrowRight className="flip-rtl size-4 text-faint" />
          </Link>
        )}

        {scope === 'trip' && (
          <>
            <SectionTitle action={<Link href="/destinations" className="text-xs font-semibold text-aurora">{t('Manage')}</Link>}>{t('Destinations')}</SectionTitle>
            <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
              {destinations.map((d) => {
                const s = summarize(trip, destinations, expenses, d.id, today)
                return (
                  <button key={d.id} onClick={() => setScope(d.id)} className="card relative isolate w-44 shrink-0 snap-start overflow-hidden p-3.5 text-start">
                    <span className="pointer-events-none absolute inset-0 -z-10" style={{ background: `linear-gradient(160deg, ${d.gradient[0]}2e 0%, transparent 60%)` }} />
                    <span className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${d.gradient[0]}, ${d.gradient[1]})`, boxShadow: `0 0 12px ${d.gradient[0]}aa` }} />
                    <div className="relative flex items-center justify-between">
                      <Flag d={d} size="md" />
                      {s.phase === 'active' && <span className="rounded-full bg-aurora/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-aurora">{t('Now')}</span>}
                      {s.phase === 'finished' && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">{t('Done')}</span>}
                    </div>
                    <div className="mt-2 font-semibold">{d.name}</div>
                    <div className="num text-[11px] text-muted">{formatDay(d.startDate)} – {formatDay(d.endDate)}</div>
                    <div className="mt-2.5"><LinearGauge progress={s.spent / Math.max(1, destinationBudget(d))} color={STATUS_COLOR[s.status]} height={5} /></div>
                    <div className="num mt-1.5 text-[11px] text-muted"><span className="font-semibold text-ink">{formatMoney(s.spent, home)}</span> / {formatMoney(destinationBudget(d), home)}</div>
                  </button>
                )
              })}
            </div>
          </>
        )}

        <SectionTitle action={<Link href="/feed" className="text-xs font-semibold text-aurora">{t('See all')}</Link>}>{t('Recent transactions')}</SectionTitle>
        <div className="card p-1.5">
          {scoped.slice(0, 6).map((e) => (
            <ExpenseRow key={e.id} e={e} home={home} showDate onClick={() => openSheet({ expenseId: e.id })} />
          ))}
          {scoped.length === 0 && <div className="p-6 text-center text-sm text-muted">{t('No expenses yet — tap + to log your first one.')}</div>}
        </div>
      </div>

      <SmartImportSheet open={importOpen} onClose={() => setImportOpen(false)} />
      <ShortcutGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  )
}

function Stat({ icon, label, value, tone, color }: { icon: React.ReactNode; label: string; value: string; tone?: string; color: string }) {
  return (
    <div className="card p-3">
      <div className="flex items-center gap-1 text-[11px] font-medium text-muted">
        <span className="grid size-5 place-items-center rounded-md" style={{ background: `color-mix(in srgb, ${color} 20%, transparent)`, color }}>{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="num mt-1 truncate text-[17px] font-bold tracking-tight" style={tone ? { color: tone } : undefined}>{value}</div>
    </div>
  )
}

function QuickAction({ onClick, icon, title, sub, tone }: { onClick: () => void; icon: React.ReactNode; title: string; sub: string; tone?: 'violet' }) {
  return (
    <motion.button whileTap={{ scale: 0.98 }} onClick={onClick} className="card flex items-center gap-3 p-3.5 text-start">
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone === 'violet' ? 'bg-gradient-to-br from-violet/30 to-pink/20 text-violet' : 'bg-gradient-to-br from-neon/25 to-sky/15 text-neon'}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block truncate text-[11px] text-muted">{sub}</span>
      </span>
    </motion.button>
  )
}
