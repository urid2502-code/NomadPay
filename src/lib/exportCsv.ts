import { costOf, live } from './budget'
import { categoryMeta, paymentLabel } from './categories'
import type { Destination, Expense, Trip } from './types'

const cell = (v: string | number | undefined | null) => {
  const s = v == null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** All live expenses as CSV (UTF-8 with BOM so Excel shows Hebrew correctly), oldest first. */
export function expensesCsv(trip: Trip, destinations: Destination[], expenses: Expense[], label: (k: string) => string): string {
  const dest = new Map(destinations.map((d) => [d.id, d.name]))
  const person = new Map(trip.people.map((p) => [p.id, p.id === trip.meId ? label('You') : p.name]))
  const home = trip.homeCurrency
  const head = [
    label('Date'), label('Until'), label('Title'), label('Category'), label('Amount'), label('Currency'),
    `${label('Amount')} (${home})`, `${label('Your share')} (${home})`, label('Destination'), label('Payment'),
    label('Paid by'), label('Split with'), label('Notes'),
  ]
  const rows = live(expenses)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.createdAt - b.createdAt)
    .map((e) => {
      const split = e.split
      const withWhom = split ? Object.entries(split.shares).filter(([, v]) => v > 0).map(([id]) => person.get(id) ?? '?').join(', ') : ''
      return [
        e.date, e.spreadUntil ?? '', e.title, label(categoryMeta(e.category, trip.customCategories).label), e.amount, e.currency,
        e.homeAmount.toFixed(2), costOf(e, trip.meId).toFixed(2), e.destinationId ? (dest.get(e.destinationId) ?? '') : '',
        label(paymentLabel(e.paymentMethod)), split ? (person.get(split.paidBy) ?? '?') : '', withWhom, e.notes ?? '',
      ].map(cell).join(',')
    })
  return '\uFEFF' + [head.map(cell).join(','), ...rows].join('\r\n')
}

/** Share the file (iPhone share sheet: save to Files, send on WhatsApp…) or fall back to a download. */
export async function saveCsv(csv: string, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([csv], filename, { type: 'text/csv' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: filename })
      return 'shared'
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  // Removing the link (or the URL) right away can make the browser drop the file name.
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url) }, 4000)
  return 'downloaded'
}
