import { describe, expect, it } from 'vitest'
import { withAmount, withDate } from './bulkEdit'
import type { Expense } from './types'

const base: Expense = {
  id: 'e1', title: 'Hotel', amount: 1000, currency: 'THB', homeAmount: 100, rate: 0.1, rateSource: 'live',
  date: '2026-12-10', destinationId: null, category: 'accommodation', paymentMethod: 'card', tags: [],
  source: 'manual', excludeFromBudget: false, createdAt: 0, updatedAt: 0,
} as unknown as Expense

describe('bulk edit', () => {
  it('moves a date and keeps a spread the same length', () => {
    expect(withDate(base, '2026-12-20').date).toBe('2026-12-20')
    const spread = withDate({ ...base, spreadUntil: '2026-12-13' }, '2026-12-20')
    expect([spread.date, spread.spreadUntil]).toEqual(['2026-12-20', '2026-12-23'])
  })

  it('sets an amount in the same currency or in the home currency', () => {
    const same = withAmount(base, 500, 'THB', 'ILS')
    expect([same.amount, same.currency, same.homeAmount, same.rateSource]).toEqual([500, 'THB', 50, 'live'])
    const home = withAmount(base, 80, 'ILS', 'ILS')
    expect([home.amount, home.currency, home.homeAmount, home.rate]).toEqual([80, 'ILS', 80, 1])
  })

  it('scales exact split shares with the new amount', () => {
    const split = withAmount({ ...base, split: { paidBy: 'me', mode: 'exact', shares: { me: 600, noa: 400 } } }, 500, 'THB', 'ILS')
    expect(split.split?.shares).toEqual({ me: 300, noa: 200 })
  })
})
