import { addDays, diffDays, eachDay, spanDays, todayISO } from './dates'
import { expenseShares, isShared } from './split'
import type { CategoryId, Destination, Expense, PaymentMethod, Trip } from './types'

export type Scope = 'trip' | string

export const live = <T extends { deleted?: boolean }>(items: T[]) => items.filter((i) => !i.deleted)

/** Destination whose dates cover `date` (latest start wins on overlap). */
export function destinationForDate(destinations: Destination[], date: string): Destination | null {
  const covering = live(destinations)
    .filter((d) => date >= d.startDate && date <= d.endDate)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
  return covering[0] ?? null
}

/** Covering destination, else the next upcoming one, else the most recent. */
export function currentDestination(destinations: Destination[], date = todayISO()): Destination | null {
  const sorted = live(destinations).sort((a, b) => a.startDate.localeCompare(b.startDate))
  return destinationForDate(sorted, date)
    ?? sorted.find((d) => d.startDate > date)
    ?? sorted[sorted.length - 1]
    ?? null
}

export function destinationBudget(d: Destination) {
  return d.budgetMode === 'daily' ? d.budgetAmount * spanDays(d.startDate, d.endDate) : d.budgetAmount
}

export function destinationDailyTarget(d: Destination) {
  return d.budgetMode === 'daily' ? d.budgetAmount : d.budgetAmount / spanDays(d.startDate, d.endDate)
}

/**
 * What an expense costs *you* in home currency: your share when it is split with companions,
 * the full amount otherwise. All budget metrics use this.
 */
export function costOf(e: Expense, meId?: string) {
  if (!meId || !isShared(e)) return e.homeAmount
  return expenseShares(e).get(meId) ?? 0
}

/** Per-day allocation of an expense in home currency (spread expenses are divided evenly). */
export function allocate(e: Expense, amount = e.homeAmount): { date: string; amount: number }[] {
  if (!e.spreadUntil || e.spreadUntil <= e.date) return [{ date: e.date, amount }]
  const days = eachDay(e.date, e.spreadUntil)
  const per = amount / days.length
  return days.map((date) => ({ date, amount: per }))
}

export function expensesInScope(expenses: Expense[], scope: Scope) {
  const all = live(expenses)
  return scope === 'trip' ? all : all.filter((e) => e.destinationId === scope)
}

/** Daily totals (home currency) of budget-counted expenses, keyed by date. */
export function dailyTotals(expenses: Expense[], meId?: string) {
  const map = new Map<string, number>()
  for (const e of expenses) {
    if (e.excludeFromBudget || e.deleted) continue
    for (const a of allocate(e, costOf(e, meId))) map.set(a.date, (map.get(a.date) ?? 0) + a.amount)
  }
  return map
}

export type PaceStatus = 'good' | 'caution' | 'over' | 'idle'

export interface BudgetSummary {
  label: string
  currencyHint?: string
  budget: number
  spent: number
  excluded: number
  remaining: number
  startDate: string
  endDate: string
  totalDays: number
  elapsedDays: number
  daysLeft: number
  dailyTarget: number
  avgDaily: number
  todaySpent: number
  todayAllowance: number
  todayLeft: number
  pace: number
  /** avg daily − daily target: negative = under budget per day. */
  paceDelta: number
  runwayDays: number
  projected: number
  status: PaceStatus
  phase: 'upcoming' | 'active' | 'finished'
}

export function paceStatus(pace: number, remaining: number): PaceStatus {
  if (remaining < 0 || pace > 1.08) return 'over'
  if (pace > 0.95) return 'caution'
  if (pace === 0) return 'idle'
  return 'good'
}

export const STATUS_COLOR: Record<PaceStatus, string> = {
  good: '#7CB518',
  caution: '#D6A24A',
  over: '#E06A64',
  idle: '#6366F1',
}

export function summarize(trip: Trip, destinations: Destination[], expenses: Expense[], scope: Scope, today = todayISO()): BudgetSummary {
  const dest = scope === 'trip' ? null : live(destinations).find((d) => d.id === scope) ?? null
  const startDate = dest?.startDate ?? trip.startDate
  const endDate = dest?.endDate ?? trip.endDate
  const budget = dest ? destinationBudget(dest) : trip.totalBudget
  const items = expensesInScope(expenses, dest ? dest.id : 'trip')

  const counted = items.filter((e) => !e.excludeFromBudget)
  const spent = counted.reduce((s, e) => s + costOf(e, trip.meId), 0)
  const excluded = items.filter((e) => e.excludeFromBudget).reduce((s, e) => s + costOf(e, trip.meId), 0)
  const remaining = budget - spent

  const totalDays = spanDays(startDate, endDate)
  const phase = today < startDate ? 'upcoming' : today > endDate ? 'finished' : 'active'
  const elapsedDays = phase === 'upcoming' ? 0 : phase === 'finished' ? totalDays : diffDays(startDate, today) + 1
  const daysLeft = phase === 'upcoming' ? totalDays : phase === 'finished' ? 0 : totalDays - elapsedDays + 1

  const daily = dailyTotals(counted, trip.meId)
  const todaySpent = phase === 'active' ? daily.get(today) ?? 0 : 0

  const dailyTarget = dest ? destinationDailyTarget(dest) : budget / totalDays
  // Average over the trip days the logged spending covers so far: start → today, or → the last logged day when
  // later days are already booked (flights, a villa paid ahead). Without that, day 1 of a trip whose next weeks
  // are already logged shows day 1 alone as the average, and the average jumps between "before" and "day 1".
  let lastDay = ''
  for (const date of daily.keys()) if (date > lastDay) lastDay = date
  const reach = phase === 'upcoming' ? lastDay : lastDay > today ? lastDay : today
  const coveredTo = reach > endDate ? endDate : reach
  const avgDays = phase === 'finished' ? totalDays : coveredTo >= startDate ? diffDays(startDate, coveredTo) + 1 : 0
  const avgDaily = avgDays > 0 ? spent / avgDays : 0
  const beforeToday = spent - todaySpent
  const todayAllowance = daysLeft > 0 ? Math.max(0, (budget - beforeToday) / daysLeft) : 0
  const todayLeft = todayAllowance - todaySpent
  const pace = dailyTarget > 0 ? avgDaily / dailyTarget : 0
  const runwayDays = avgDaily > 0 ? Math.max(0, remaining) / avgDaily : Infinity
  // The days not yet covered, at the average so far.
  const projected = phase === 'finished' ? spent : spent + avgDaily * Math.max(0, totalDays - avgDays)

  return {
    label: dest ? dest.name : trip.name,
    currencyHint: dest?.currency,
    budget, spent, excluded, remaining, startDate, endDate, totalDays, elapsedDays, daysLeft,
    dailyTarget, avgDaily, todaySpent, todayAllowance, todayLeft, pace, paceDelta: avgDaily - dailyTarget, runwayDays, projected,
    status: paceStatus(pace, remaining),
    phase,
  }
}

export function categoryBreakdown(expenses: Expense[], includeExcluded = true, meId?: string) {
  const map = new Map<CategoryId, number>()
  for (const e of live(expenses)) {
    if (!includeExcluded && e.excludeFromBudget) continue
    map.set(e.category, (map.get(e.category) ?? 0) + costOf(e, meId))
  }
  return [...map.entries()].map(([category, value]) => ({ category, value })).sort((a, b) => b.value - a.value)
}

export function paymentBreakdown(expenses: Expense[], meId?: string) {
  const map = new Map<PaymentMethod, number>()
  for (const e of live(expenses)) map.set(e.paymentMethod, (map.get(e.paymentMethod) ?? 0) + costOf(e, meId))
  return map
}

export function dailySeries(expenses: Expense[], start: string, end: string, target: number, today = todayISO(), meId?: string) {
  const daily = dailyTotals(live(expenses), meId)
  const last = end < today ? end : today
  if (last < start) return []
  return eachDay(start, last).map((date) => ({ date, spent: daily.get(date) ?? 0, target }))
}

export function lastNDays(n: number, today = todayISO()) {
  return eachDay(addDays(today, -(n - 1)), today)
}
