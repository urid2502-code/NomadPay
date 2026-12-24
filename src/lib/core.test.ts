import { describe, expect, it } from 'vitest'
import { buildApplePayExpense, normalizeApplePayPayload } from './applePay'
import { allocate, summarize } from './budget'
import { evaluateExpression, groupDigits } from './calc'
import { guessCategory } from './categories'
import { fallbackTable } from './currencies'
import { parseAmountString, parseTimestamp, parseTransactionText } from './parse'
import { computeBalances, pairwiseBalances, simplifyDebts } from './split'
import type { Destination, Expense, Trip } from './types'

const trip: Trip = {
  id: 'trip', name: 'T', startDate: '2026-12-01', endDate: '2026-12-10', homeCurrency: 'ILS', totalBudget: 1000,
  people: [{ id: 'a', name: 'A', color: '' }, { id: 'b', name: 'B', color: '' }, { id: 'c', name: 'C', color: '' }],
  meId: 'a', rateOverrides: {}, updatedAt: 0,
}
const thailand: Destination = {
  id: 'th', name: 'Thailand', countryCode: 'TH', flag: '🇹🇭', gradient: ['#000', '#fff'], startDate: '2026-12-01', endDate: '2026-12-10',
  currency: 'THB', budgetMode: 'daily', budgetAmount: 100, updatedAt: 0,
}
const exp = (p: Partial<Expense>): Expense => ({
  id: Math.random().toString(36), title: 'x', amount: 0, currency: 'ILS', homeAmount: 0, rate: 1, rateSource: 'live', date: '2026-12-01',
  destinationId: 'th', category: 'food', paymentMethod: 'cash', source: 'manual', tags: [], excludeFromBudget: false, createdAt: 0, updatedAt: 0, ...p,
})

describe('keypad calculator', () => {
  it('respects operator precedence and symbols', () => {
    expect(evaluateExpression('120+30×2')).toBe(180)
    expect(evaluateExpression('1,000÷4−50')).toBe(200)
  })
  it('adds thousands separators for display, not after the decimal point', () => {
    expect(groupDigits('250000')).toBe('250,000')
    expect(groupDigits('1250000+3500.5')).toBe('1,250,000+3,500.5')
    expect(groupDigits('0.12345')).toBe('0.12345')
    expect(groupDigits('999×1000.')).toBe('999×1,000.')
    expect(groupDigits('0')).toBe('0')
  })
  it('rejects incomplete or invalid input', () => {
    expect(evaluateExpression('12+')).toBeNull()
    expect(evaluateExpression('5÷0')).toBeNull()
  })
})

describe('amount parsing', () => {
  it('handles symbols, codes and locale separators', () => {
    expect(parseAmountString('฿1,250.00')).toEqual({ amount: 1250, currency: 'THB' })
    expect(parseAmountString('45.000 ₫')).toEqual({ amount: 45000, currency: 'VND' })
    expect(parseAmountString('1.234,50 €')).toEqual({ amount: 1234.5, currency: 'EUR' })
    expect(parseAmountString('Rs 500', 'NPR')).toEqual({ amount: 500, currency: 'NPR' })
  })
})

describe('smart paste', () => {
  it('reads an Israeli card SMS', () => {
    const r = parseTransactionText('בכרטיסך המסתיים ב-4821 אושרה עסקה ב-12/12 בסך 1,250.00 THB בבית עסק KHAO SOI KHUN YAI.', undefined, '2026-12-13')
    expect(r).toMatchObject({ amount: 1250, currency: 'THB', merchant: 'KHAO SOI KHUN YAI', date: '2026-12-12', cardLast4: '4821' })
  })
  it('reads an English bank notification and categorises it', () => {
    const r = parseTransactionText('Revolut: You spent ฿389.00 at 7-ELEVEN SUKHUMVIT 11 on Dec 12, 2026 18:42 with card ending 9932.', undefined, '2026-12-13')
    expect(r).toMatchObject({ amount: 389, currency: 'THB', merchant: '7-ELEVEN SUKHUMVIT 11', date: '2026-12-12', time: '18:42', category: 'food', cardLast4: '9932' })
  })
  it('reads a Wallet screenshot OCR dump', () => {
    const r = parseTransactionText('Apple Pay\nGrab\n฿146.00\nToday, 9:15 PM', undefined, '2026-12-13')
    expect(r).toMatchObject({ amount: 146, currency: 'THB', merchant: 'Grab', date: '2026-12-13', time: '21:15', category: 'transport', isApplePay: true })
  })
})

describe('category keywords', () => {
  it('maps common merchants', () => {
    expect(guessCategory('GRAB*A-7XYZ')).toBe('transport')
    expect(guessCategory('Lub d Hostel Silom')).toBe('accommodation')
    expect(guessCategory('GrabFood')).toBe('food')
    expect(guessCategory('Café Amazon')).toBe('coffee')
    expect(guessCategory('Lomprayah ferry')).toBe('transport')
    expect(guessCategory('Laundry service')).toBe('services')
  })
})

describe('budget', () => {
  it('spreads multi-day expenses evenly', () => {
    const a = allocate(exp({ homeAmount: 300, date: '2026-12-01', spreadUntil: '2026-12-03' }))
    expect(a.map((x) => x.amount)).toEqual([100, 100, 100])
    expect(a[2].date).toBe('2026-12-03')
  })
  it('excludes one-offs from daily average but still reports them', () => {
    const s = summarize(trip, [thailand], [
      exp({ homeAmount: 150, date: '2026-12-01' }),
      exp({ homeAmount: 50, date: '2026-12-02' }),
      exp({ homeAmount: 900, date: '2026-12-02', excludeFromBudget: true }),
    ], 'th', '2026-12-02')
    expect(s.budget).toBe(1000)
    expect(s.spent).toBe(200)
    expect(s.excluded).toBe(900)
    expect(s.avgDaily).toBe(100)
    expect(s.pace).toBe(1)
    expect(s.todayAllowance).toBeCloseTo((1000 - 150) / 9)
  })
  it('averages planned spending over the covered trip days before departure', () => {
    const s = summarize(trip, [thailand], [
      exp({ homeAmount: 100, date: '2026-12-01' }),
      exp({ homeAmount: 200, date: '2026-12-03' }),
    ], 'th', '2026-11-20')
    expect(s.phase).toBe('upcoming')
    expect(s.avgDaily).toBe(100)
    expect(s.projected).toBe(300 + 100 * 7)
  })
  it('on day 1 averages over the days already booked, not day 1 alone', () => {
    const s = summarize(trip, [thailand], [
      exp({ homeAmount: 400, date: '2026-12-01' }),
      exp({ homeAmount: 200, date: '2026-12-03', spreadUntil: '2026-12-05' }),
    ], 'th', '2026-12-01')
    expect(s.todaySpent).toBe(400)
    expect(s.avgDaily).toBe(120)
    expect(s.projected).toBe(600 + 120 * 5)
  })
  it('counts only your share of split expenses and reports per-day pace delta', () => {
    const s = summarize(trip, [thailand], [
      exp({ homeAmount: 300, date: '2026-12-01', split: { paidBy: 'b', mode: 'equal', shares: { a: 1, b: 1, c: 1 } } }),
      exp({ homeAmount: 90, date: '2026-12-01', split: { paidBy: 'a', mode: 'equal', shares: { b: 1, c: 1 } } }),
    ], 'th', '2026-12-01')
    expect(s.spent).toBe(100)
    expect(s.paceDelta).toBe(0)
  })
})

describe('splitting', () => {
  it('computes balances with exact amounts and settlements, then simplifies', () => {
    const net = computeBalances(trip.people, [
      exp({ homeAmount: 300, split: { paidBy: 'a', mode: 'equal', shares: { a: 1, b: 1, c: 1 } } }),
      exp({ homeAmount: 100, amount: 100, split: { paidBy: 'b', mode: 'exact', shares: { a: 70, b: 30 } } }),
    ], [{ id: 's', from: 'c', to: 'a', amount: 50, date: '2026-12-02', updatedAt: 0 }])
    expect(Object.fromEntries(net)).toEqual({ a: 80, b: -30, c: -50 })
    expect(simplifyDebts(net)).toEqual([{ from: 'c', to: 'a', amount: 50 }, { from: 'b', to: 'a', amount: 30 }])
  })
  it('gives a joined friend their own balance with each person from what involves them', () => {
    const expenses = [
      exp({ homeAmount: 300, split: { paidBy: 'a', mode: 'equal', shares: { a: 1, b: 1, c: 1 } } }),
      exp({ homeAmount: 100, amount: 100, split: { paidBy: 'b', mode: 'exact', shares: { a: 70, b: 30 } } }),
      exp({ homeAmount: 60, split: { paidBy: 'c', mode: 'equal', shares: { a: 1, c: 1 } } }),
    ]
    const settlements = [{ id: 's', from: 'b', to: 'a', amount: 20, date: '2026-12-02', updatedAt: 0 }]
    expect(Object.fromEntries(pairwiseBalances('b', expenses, settlements))).toEqual({ a: -10 })
    expect(Object.fromEntries(pairwiseBalances('a', expenses, settlements))).toEqual({ b: 10, c: 70 })
  })
})

describe('apple pay webhook mapping', () => {
  const ctx = { trip, destinations: [thailand], rates: fallbackTable(), defaultHome: 'ILS' as const, now: new Date('2026-12-05T12:00:00') }
  it('matches destination by timestamp, converts and categorises', () => {
    const r = buildApplePayExpense({ amount: '฿200.00', merchant: '7-Eleven', card_name: 'Revolut', timestamp: '2026-12-04T20:15:00+07:00' }, ctx)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.expense).toMatchObject({ amount: 200, currency: 'THB', date: '2026-12-04', time: '20:15', destinationId: 'th', category: 'food', source: 'apple_pay' })
    expect(r.expense.homeAmount).toBeCloseTo((200 * 3.3) / 32.4, 1)
  })
  it('falls back to destination currency and yields a stable id for retries', () => {
    const a = buildApplePayExpense({ amount: 120, merchant: 'Grab', timestamp: '2026-12-04T09:00' }, ctx)
    const b = buildApplePayExpense({ amount: 120, merchant: 'Grab', timestamp: '2026-12-04T09:00' }, ctx)
    expect(a.ok && a.expense.currency).toBe('THB')
    expect(a.ok && b.ok && a.expense.id === b.expense.id).toBe(true)
  })
  it('rejects payloads without an amount', () => {
    expect(buildApplePayExpense({ merchant: 'x' }, ctx)).toMatchObject({ ok: false, status: 422 })
  })
  it('accepts whatever a Hebrew iPhone Shortcut sends', () => {
    const hebrewKeys = normalizeApplePayPayload('{"סכום":"\u200f45.90\u00a0₪","בית עסק":"Aroma"}')
    expect(hebrewKeys).toMatchObject({ amount: '45.90\u00a0₪', merchant: 'Aroma' })
    const r = buildApplePayExpense(hebrewKeys!, ctx)
    expect(r.ok && r.expense).toMatchObject({ amount: 45.9, currency: 'ILS', title: 'Aroma' })
    expect(normalizeApplePayPayload({ Amount: '₪12.50', Merchant: 'Grab' })).toMatchObject({ amount: '₪12.50', merchant: 'Grab' })
    expect(normalizeApplePayPayload('7-Eleven\n฿146.00')).toMatchObject({ amount: 146, currency: 'THB', merchant: '7-Eleven' })
  })
  it('logs lock-screen quick adds with the chosen menu labels and no Apple Pay badge', () => {
    const r = buildApplePayExpense({ amount: '150', category: 'Food & Drink', payment_method: 'Cash', timestamp: '2026-12-04T13:00' }, ctx)
    expect(r.ok && r.expense).toMatchObject({ amount: 150, currency: 'THB', category: 'food', paymentMethod: 'cash', source: 'manual', title: 'Food & Drink' })
    const c = buildApplePayExpense({ amount: 80, category: 'coffee', payment_method: 'Credit/Debit', merchant: 'Café Amazon' }, ctx)
    expect(c.ok && c.expense).toMatchObject({ category: 'coffee', paymentMethod: 'card', title: 'Café Amazon' })
  })
  it('keeps the phone-local date from Shortcuts timestamps', () => {
    expect(parseTimestamp('2026-12-04T23:50:00+07:00')).toEqual({ date: '2026-12-04', time: '23:50' })
  })
})
