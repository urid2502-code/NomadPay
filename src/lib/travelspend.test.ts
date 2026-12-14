import { describe, expect, it } from 'vitest'
import corfu from './__fixtures__/travelspend-corfu.json'
import { inferYear, mergePages, parseTravelSpendPage, type TravelSpendRow } from './travelspend'

describe('TravelSpend screenshot import', () => {
  // Real Tesseract (heb+eng) output for a TravelSpend "Entries" screenshot.
  const { rows, lastDate } = parseTravelSpendPage(corfu, '', new Date(2026, 11, 14))

  it('reads every row of the day with title, amount, category and payment', () => {
    expect(rows.map((r) => [r.date, r.title, r.amount, r.category, r.paymentMethod])).toEqual([
      ['2026-06-23', 'מזומן', 146, 'services', 'card'],
      ['2026-06-23', 'ביטוח', 8, 'services', 'card'],
      ['2026-06-23', 'חבילת גלישה', 11.07, 'services', 'card'],
      ['2026-06-23', 'רכב', 32.6, 'transport', 'card'],
      ['2026-06-23', 'מלון', 114.6, 'accommodation', 'card'],
      ['2026-06-23', 'טיסה הלוך', 650, 'flights', 'card'],
    ])
    expect(lastDate).toBe('2026-06-23')
  })

  it('keeps the original currency when TravelSpend shows one', () => {
    expect(rows.find((r) => r.title === 'חבילת גלישה')?.original).toEqual({ amount: 3.8, currency: 'USD' })
    expect(rows.find((r) => r.title === 'מלון')?.original).toBeUndefined()
  })

  it('reads "Today" / "Yesterday" day headers', () => {
    const word = (text: string, x0: number, y0: number, x1 = x0 + 100) => ({ text, x0, y0, x1, y1: y0 + 26 })
    const page = {
      width: 1290,
      words: [
        word('Yesterday', 50, 100), word('₪40.00', 1100, 100),
        word('Taxi', 183, 200), word('40.00', 1100, 210),
        word('Transportation', 183, 250, 420), word('•', 440, 250, 450), word('Cash', 470, 250),
      ],
    }
    const { rows } = parseTravelSpendPage(page, '', new Date(2026, 11, 14))
    expect(rows.map((r) => [r.date, r.title, r.amount, r.paymentMethod])).toEqual([['2026-12-13', 'Taxi', 40, 'cash']])
  })

  it('infers the year from the weekday', () => {
    expect(inferYear(5, 23, 2, new Date(2026, 11, 14))).toBe(2026) // Tue 23 Jun 2026
    expect(inferYear(5, 23, 5, new Date(2026, 11, 14))).toBe(2023) // Fri 23 Jun 2023
  })

  it('drops rows repeated across overlapping screenshots but keeps real duplicates', () => {
    const r = (title: string, amount: number): TravelSpendRow => ({ date: '2026-06-23', title, amount, categoryLabel: 'Food', category: 'food', paymentLabel: 'Cash', paymentMethod: 'cash' })
    const merged = mergePages([[r('Coffee', 5), r('Coffee', 5), r('Taxi', 9)], [r('Taxi', 9), r('Hotel', 80)]])
    expect(merged.map((x) => x.title)).toEqual(['Coffee', 'Coffee', 'Taxi', 'Hotel'])
  })
})
