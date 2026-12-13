import { categoryMeta, paymentLabel } from '../categories'
import type { Destination, Expense, Settlement, Trip } from '../types'

export interface Backup {
  app: 'nomadpay'
  version: 1
  exportedAt: string
  trip: Trip
  destinations: Destination[]
  expenses: Expense[]
  settlements: Settlement[]
}

const HEADERS = ['Date', 'Time', 'Title', 'Category', 'Amount', 'Currency', 'Home amount', 'Home currency', 'Rate', 'Destination', 'Payment', 'Source', 'Card', 'Tags', 'Notes', 'Excluded', 'Spread until', 'Paid by', 'Split with', 'Lat', 'Lng'] as const

function rows(trip: Trip, destinations: Destination[], expenses: Expense[]) {
  const destName = new Map(destinations.map((d) => [d.id, d.name]))
  const person = new Map(trip.people.map((p) => [p.id, p.name]))
  return expenses.map((e) => [
    e.date, e.time ?? '', e.title, categoryMeta(e.category, trip.customCategories).label, e.amount, e.currency, e.homeAmount, trip.homeCurrency, e.rate,
    e.destinationId ? destName.get(e.destinationId) ?? '' : '', paymentLabel(e.paymentMethod), e.source, e.cardName ?? '', e.tags.join(' '), e.notes ?? '',
    e.excludeFromBudget ? 'yes' : '', e.spreadUntil ?? '', e.split ? person.get(e.split.paidBy) ?? '' : '',
    e.split ? Object.keys(e.split.shares).map((id) => person.get(id) ?? id).join(', ') : '', e.location?.lat ?? '', e.location?.lng ?? '',
  ] as (string | number)[])
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const stamp = () => new Date().toISOString().slice(0, 10)

export function exportCSV(trip: Trip, destinations: Destination[], expenses: Expense[]) {
  const esc = (v: string | number) => {
    const s = String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [HEADERS.join(','), ...rows(trip, destinations, expenses).map((r) => r.map(esc).join(','))]
  // BOM so Excel opens Hebrew/Vietnamese text as UTF-8
  download(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `nomadpay-${stamp()}.csv`)
}

export async function exportXLSX(trip: Trip, destinations: Destination[], expenses: Expense[]) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const header = HEADERS.map((h) => ({ value: h, fontWeight: 'bold' as const }))
  const data = rows(trip, destinations, expenses).map((r) => r.map((v) => ({ value: v })))
  const destHeader = ['Destination', 'Start', 'End', 'Currency', 'Budget mode', `Budget (${trip.homeCurrency})`, `Spent (${trip.homeCurrency})`].map((h) => ({ value: h, fontWeight: 'bold' as const }))
  const destRows = destinations.map((d) => {
    const spent = expenses.filter((e) => e.destinationId === d.id && !e.excludeFromBudget).reduce((s, e) => s + e.homeAmount, 0)
    return [d.name, d.startDate, d.endDate, d.currency, d.budgetMode, d.budgetAmount, Math.round(spent * 100) / 100].map((v) => ({ value: v }))
  })
  await writeXlsxFile([
    { sheet: 'Expenses', data: [header, ...data] },
    { sheet: 'Destinations', data: [destHeader, ...destRows] },
  ]).toFile(`nomadpay-${stamp()}.xlsx`)
}

export function exportJSON(trip: Trip, destinations: Destination[], expenses: Expense[], settlements: Settlement[]) {
  const backup: Backup = { app: 'nomadpay', version: 1, exportedAt: new Date().toISOString(), trip, destinations, expenses, settlements }
  download(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), `nomadpay-backup-${stamp()}.json`)
}

export function parseBackup(text: string): Backup {
  const json = JSON.parse(text) as Omit<Partial<Backup>, 'app'> & { app?: string }
  if (!['nomadpay', 'smartspend'].includes(json.app ?? '') || !json.trip || !Array.isArray(json.expenses) || !Array.isArray(json.destinations)) {
    throw new Error('Not a NomadPay backup file')
  }
  return { ...json, app: 'nomadpay', settlements: json.settlements ?? [] } as Backup
}
