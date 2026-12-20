'use client'

import { motion } from 'framer-motion'
import { ArrowRight, CalendarClock, CloudOff, Pencil, TrendingUp, Users, Wallet, X } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AppHeader, ScopeSwitcher } from '@/components/AppHeader'
import { ExpenseRow, PageSkeleton } from '@/components/ExpenseRow'
import { AnimatedMoney, LinearGauge, RadialGauge } from '@/components/Gauges'
import { RollingText } from '@/components/RollingText'
import { DestinationCarousel, flagBackground } from '@/components/DestinationCarousel'
import { Flag } from '@/components/Flag'
import { Wordmark } from '@/components/Logo'
import { usePaceLabel } from '@/components/PaceLabel'
import { SectionTitle } from '@/components/ui'
import { accentPalette } from '@/lib/accents'
import { currentDestination, dailyTotals, destinationBudget, expensesInScope, lastNDays, STATUS_COLOR, summarize } from '@/lib/budget'
import { useAppState, useT } from '@/lib/client/store'
import { asset } from '@/lib/config'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import { computeBalances, simplifyDebts } from '@/lib/split'

/** Gauge/pill colours that read well on the dark hero card; "good" follows the colour theme. */
const HERO_TONE = { caution: '#FFC857', over: '#FF8A85' } as const

export default function HomePage() {
  const { ready, trip, destinations, expenses, settlements, scope, setScope, openSheet, setScopeEdit, accent, lang, sync, signIn } = useAppState('ready', 'trip', 'destinations', 'expenses', 'settlements', 'scope', 'setScope', 'openSheet', 'setScopeEdit', 'accent', 'lang', 'sync', 'signIn')
  const t = useT()
  const paceLabel = usePaceLabel()
  const today = todayISO()
  const home = trip.homeCurrency

  useEffect(() => {
    if (!ready) return
    if (new URLSearchParams(window.location.search).get('add') === '1') {
      openSheet()
      window.history.replaceState(null, '', asset('/'))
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
  const palette = accentPalette(accent)
  const arrow = lang === 'he' ? '\u2190' : '\u2192'
  const heroTone = pace.tone === 'good' ? palette.neon : pace.tone === 'idle' ? palette.soft : HERO_TONE[pace.tone]
  const paceColor = STATUS_COLOR[pace.tone]
  const spentRatio = summary.budget ? summary.spent / summary.budget : 0
  // No budget set: show what was spent instead of a negative "remaining".
  const noBudget = summary.budget <= 0
  const elapsedRatio = summary.totalDays ? summary.elapsedDays / summary.totalDays : 0
  const todayRatio = summary.todayAllowance > 0 ? Math.min(1, summary.todaySpent / summary.todayAllowance) : 0
  const weekMax = Math.max(summary.dailyTarget, ...week.map((w) => w.value), 1)
  const myBalance = balances.get(trip.meId) ?? 0
  const activeSummary = active ? summarize(trip, destinations, expenses, active.id, today) : null

  return (
    <>
      <AppHeader page={t('Home')}>
        <ScopeSwitcher />
      </AppHeader>

      <div className="px-4 pt-4">
        {/* Hero: remaining budget + pace arc */}
        <motion.section
          key={scope}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          whileTap={{ scale: 0.985 }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
          onClick={() => setScopeEdit(scope)}
          role="button" aria-label={t('Edit')}
          className="hero-bg glass-card relative cursor-pointer overflow-hidden rounded-[26px] p-5 text-[#E6F0F1]"
          style={{
            ['--hero-d' as string]: dest ? flagBackground(dest) : `linear-gradient(140deg, ${palette.hero[0]} 0%, ${palette.hero[1]} 45%, ${palette.hero[2]} 100%)`,
            ['--hero-l' as string]: dest ? flagBackground(dest) : `linear-gradient(140deg, ${palette.heroLight[0]} 0%, ${palette.heroLight[1]} 50%, ${palette.heroLight[2]} 100%)`,
            boxShadow: `0 12px 26px -20px ${palette.accent}66`,
          }}
        >
          {/* Soft glows are radial gradients, not blurred circles: a CSS blur filter here made iOS Safari draw
              squares around anything layered on top of it (the budget ring). */}
          <div className="pointer-events-none absolute -end-28 -top-32 size-80 rounded-full" style={{ background: `radial-gradient(closest-side, ${palette.accent}33, transparent)` }} />
          <div className="hero-blob-2 pointer-events-none absolute -bottom-32 -start-24 size-72 rounded-full" />
          <div className="relative flex items-center justify-between text-[12px] font-medium text-[#BFE3E5]/80">
            <span className="truncate">{dest ? <span className="inline-flex items-center gap-1.5"><Flag d={dest} size="sm" />{dest.name}</span> : t('Total trip')}</span>
            <span className="num inline-flex items-center gap-1.5">{summary.phase === 'upcoming' ? t('Upcoming') : t('Day {n} of {total}', { n: summary.elapsedDays, total: summary.totalDays })}<Pencil className="size-3 opacity-70" /></span>
          </div>
          <div className="relative mt-3 flex items-center gap-5">
            <div data-fly-target="ring" className="shrink-0 rounded-full">
            <RadialGauge progress={spentRatio} marker={summary.phase === 'active' ? elapsedRatio : undefined} color={heroTone} track="rgba(230,240,241,0.14)" size={124} stroke={10}>
              <div>
                <div className="num text-[22px] font-bold">{noBudget ? '—' : <RollingText text={`${Math.round(spentRatio * 100)}%`} />}</div>
                <div className="text-[10px] font-medium text-[#BFE3E5]/70">{noBudget ? t('No budget') : t('Spent')}</div>
              </div>
            </RadialGauge>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs text-[#BFE3E5]/75">{noBudget ? t('Spent') : t('Remaining')}</div>
              <AnimatedMoney value={noBudget ? summary.spent : summary.remaining} currency={home} className="block text-[30px] font-bold leading-tight tracking-tight text-white" />
              <div className="num mt-0.5 text-xs text-[#BFE3E5]/75">{noBudget ? t('No budget · tap to set one') : t('{spent} of {budget}', { spent: formatMoney(summary.spent, home), budget: formatMoney(summary.budget, home) })}</div>
              {dest?.budgetInput && dest.budgetInput.currency !== home && (
                <div className="num text-[11px] text-[#BFE3E5]/60">{t('Budget')} {formatMoney(dest.budgetInput.amount, dest.budgetInput.currency)}</div>
              )}
              {pace.text && (
                <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-1 text-[11px] font-semibold" style={{ color: heroTone }}>
                  <span className="size-1.5 rounded-full" style={{ background: heroTone }} />
                  <span className="num">{pace.text}</span>
                </div>
              )}
            </div>
          </div>
          <div className="num relative mt-4 flex justify-between border-t border-white/10 pt-3 text-[11px] text-[#BFE3E5]/70">
            <span>{formatDay(summary.startDate)} {arrow} {trip.openEnded && scope === 'trip' ? t('No return date') : formatDay(summary.endDate)}</span>
            <span>{t('{n}% of days', { n: Math.round(elapsedRatio * 100) })}</span>
          </div>
        </motion.section>

        {/* Quick summary */}
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          <Stat icon={<CalendarClock className="size-3.5" />} color="#FFA94D" label={t('Spent today')} value={formatMoney(summary.todaySpent, home)} />
          {noBudget
            ? <Stat icon={<Wallet className="size-3.5" />} color={palette.accent} label={t('Spent')} value={formatMoney(summary.spent, home, { compact: true })} />
            : <Stat icon={<Wallet className="size-3.5" />} color={palette.accent} label={t('Remaining')} value={formatMoney(summary.remaining, home, { compact: true })} tone={summary.remaining < 0 ? STATUS_COLOR.over : undefined} />}
          <Stat icon={<TrendingUp className="size-3.5" />} color="#C77DFF" label={t('Avg daily')} value={formatMoney(summary.avgDaily, home)} tone={pace.tone === 'over' ? STATUS_COLOR.over : undefined} />
        </div>

        <BackupReminder
          show={!sync.user && expenses.some((e) => !e.deleted && !e.id.startsWith('seed_'))}
          onSignIn={() => void signIn()}
        />

        {/* Countries carousel (Total trip view) */}
        {scope === 'trip' && destinations.length > 0 && (
          <>
            <SectionTitle action={<Link href="/destinations" className="text-xs font-semibold text-aurora">{t('Manage')}</Link>}>{t('Destinations')}</SectionTitle>
            <DestinationCarousel />
          </>
        )}

        {/* Today (needs a budget to have a daily allowance) */}
        {summary.phase === 'active' && !noBudget && (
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
            {summary.dailyTarget > 0 && <div className="num text-xs text-muted">{t('daily target {amount}', { amount: formatMoney(summary.dailyTarget, home) })}</div>}
          </div>
          <div className="relative mt-3 flex h-24 items-end gap-2" dir="ltr">
            {summary.dailyTarget > 0 && <div className="absolute inset-x-0 border-t border-dashed border-line-strong" style={{ bottom: `${(summary.dailyTarget / weekMax) * 100}%` }} />}
            {week.map((w, i) => (
              <div key={w.date} className="flex h-full flex-1 flex-col items-center justify-end">
                <motion.div
                  className="w-full rounded-md"
                  style={{ background: summary.dailyTarget > 0 && w.value > summary.dailyTarget ? `linear-gradient(180deg, ${STATUS_COLOR.over}, ${STATUS_COLOR.over}66)` : 'linear-gradient(180deg, var(--neon), color-mix(in srgb, var(--accent) 40%, transparent))', opacity: w.date === today ? 1 : 0.75, boxShadow: w.date === today ? '0 0 14px -2px var(--glow)' : undefined }}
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

        {transfers.length > 0 && (
          <Link href="/stats?tab=peers" className="card mt-3 flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-orange/30 to-pink/20 text-orange"><Users className="size-[18px]" /></div>
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold">{t('Who owes whom')} · <span className="num" style={{ color: myBalance >= 0 ? STATUS_COLOR.good : STATUS_COLOR.over }}>{formatMoney(myBalance, home, { sign: true })}</span></div>
              <div className="num truncate text-xs text-muted">
                {transfers.slice(0, 2).map((x) => `${trip.people.find((p) => p.id === x.from)?.name} ${arrow} ${trip.people.find((p) => p.id === x.to)?.name} ${formatMoney(x.amount, home)}`).join(' · ')}
              </div>
            </div>
            <ArrowRight className="flip-rtl size-4 text-faint" />
          </Link>
        )}


        <SectionTitle action={<Link href="/feed" className="text-xs font-semibold text-aurora">{t('See all')}</Link>}>{t('Recent transactions')}</SectionTitle>
        <div className="card p-1.5">
          {scoped.slice(0, 6).map((e) => (
            <ExpenseRow key={e.id} e={e} home={home} showDate onClick={() => openSheet({ expenseId: e.id })} />
          ))}
          {scoped.length === 0 && <div className="p-6 text-center text-sm text-muted">{t('No expenses yet — tap + to log your first one.')}</div>}
        </div>
      </div>
    </>
  )
}

function Stat({ icon, label, value, tone, color }: { icon: React.ReactNode; label: string; value: string; tone?: string; color: string }) {
  return (
    <div className="card p-3">
      <span className="grid size-6 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${color} 20%, transparent)`, color }}>{icon}</span>
      <div className="mt-1.5 truncate text-[11px] font-medium text-muted">{label}</div>
      <div className="num mt-0.5 truncate text-[17px] font-bold tracking-tight" style={tone ? { color: tone } : undefined}><RollingText text={value} /></div>
    </div>
  )
}

const SNOOZE_KEY = 'np-backup-snooze'
const SNOOZE_DAYS = 7

/** Signed-out users keep their data only on this phone: nudge them (gently, snoozable) to back it up. */
function BackupReminder({ show, onSignIn }: { show: boolean; onSignIn: () => void }) {
  const t = useT()
  const [snoozed, setSnoozed] = useState(true)
  useEffect(() => {
    const until = Number(localStorage.getItem(SNOOZE_KEY) ?? 0)
    setSnoozed(Date.now() < until)
  }, [])
  if (!show || snoozed) return null
  const snooze = () => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000))
    setSnoozed(true)
  }
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="card mt-3 flex items-start gap-3 p-3.5"
      style={{ boxShadow: 'inset 0 0 0 1px color-mix(in srgb, #FFA94D 35%, transparent)' }}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: 'color-mix(in srgb, #FFA94D 18%, transparent)', color: '#FFA94D' }}>
        <CloudOff className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold">{t('Your expenses are only on this phone')}</div>
        <div className="mt-0.5 text-xs text-muted">{t('Sign in with Google to back them up and get them back on any device.')}</div>
        <button onClick={onSignIn} className="mt-2 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#1f1f1f] shadow-sm">{t('Back up now')}</button>
      </div>
      <button onClick={snooze} aria-label={t('Remind me later')} className="-m-1 grid size-8 shrink-0 place-items-center rounded-full text-muted">
        <X className="size-4" />
      </button>
    </motion.div>
  )
}
