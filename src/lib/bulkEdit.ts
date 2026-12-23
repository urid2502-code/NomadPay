import { roundMoney } from './currencies'
import { addDays, diffDays } from './dates'
import type { Expense } from './types'

/** Moves an expense to another day; one spread over several days keeps its length. */
export function withDate(e: Expense, date: string): Expense {
  const spreadUntil = e.spreadUntil ? addDays(e.spreadUntil, diffDays(e.date, date)) : e.spreadUntil
  return { ...e, date, ...(spreadUntil ? { spreadUntil } : {}) }
}

/**
 * Sets the amount. `currency` is the expense's own currency when every picked expense shares it; otherwise the
 * amount is in the home currency and the expense becomes a home-currency expense. Exact split shares are scaled
 * so they still add up.
 */
export function withAmount(e: Expense, amount: number, currency: string, home: string): Expense {
  const sameCurrency = currency === e.currency
  const rate = sameCurrency ? e.rate : currency === home ? 1 : e.rate
  const next: Expense = {
    ...e,
    amount: roundMoney(amount),
    currency,
    rate,
    homeAmount: roundMoney(amount * rate),
    ...(sameCurrency ? {} : { rateSource: 'manual' as const }),
  }
  if (e.split?.mode === 'exact' && e.amount > 0) {
    const k = amount / e.amount
    next.split = { ...e.split, shares: Object.fromEntries(Object.entries(e.split.shares).map(([p, v]) => [p, roundMoney(v * k)])) }
  }
  return next
}
