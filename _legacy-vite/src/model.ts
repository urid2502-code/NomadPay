export type Currency = 'ILS' | 'USD' | 'INR' | 'NPR' | 'THB' | 'VND' | 'EUR'

export type Category =
  | 'Accommodation'
  | 'Food & drink'
  | 'Transport'
  | 'Flights & ferries'
  | 'Activities'
  | 'Shopping'
  | 'SIM & data'
  | 'Health & visas'
  | 'Nightlife'
  | 'Other'

export type PaymentMethod = 'Cash' | 'Credit card' | 'Travel card' | 'Transfer'

export interface Destination {
  id: string
  name: string
  country: string
  flag: string
  startDate: string
  endDate: string
  currency: Currency
  budget: number
  color: string
}

export interface Expense {
  id: string
  description: string
  amount: number
  currency: Currency
  homeAmount: number
  exchangeRate: number
  destinationId: string
  category: Category
  paymentMethod: PaymentMethod
  date: string
  note?: string
  excludedFromBudget: boolean
  paidBy: string
  splitWith: string[]
  spreadEndDate?: string
  receiptDataUrl?: string
}

export interface Settlement {
  id: string
  from: string
  to: string
  amount: number
  date: string
}

export interface TripState {
  tripName: string
  startDate: string
  endDate: string
  homeCurrency: 'ILS' | 'USD'
  budget: number
  destinations: Destination[]
  expenses: Expense[]
  companions: string[]
  settlements: Settlement[]
  updatedAt: number
}

const daysFromToday = (offset: number) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return date.toISOString().slice(0, 10)
}

const expense = (
  id: string,
  description: string,
  amount: number,
  currency: Currency,
  homeAmount: number,
  destinationId: string,
  category: Category,
  paymentMethod: PaymentMethod,
  daysAgo: number,
  note?: string,
): Expense => ({
  id,
  description,
  amount,
  currency,
  homeAmount,
  exchangeRate: homeAmount / amount,
  destinationId,
  category,
  paymentMethod,
  date: daysFromToday(-daysAgo),
  note,
  excludedFromBudget: false,
  paidBy: id === 'e-5' ? 'Maya' : 'Uri',
  splitWith: id === 'e-1' || id === 'e-5' ? ['Uri', 'Maya'] : [],
})

export const initialState: TripState = {
  tripName: 'הטיול הגדול',
  startDate: '2026-10-12',
  endDate: '2027-02-08',
  homeCurrency: 'ILS',
  budget: 180000,
  companions: ['Maya'],
  settlements: [],
  updatedAt: Date.now(),
  destinations: [
    { id: 'india', name: 'India', country: 'India', flag: '🇮🇳', startDate: '2026-10-12', endDate: '2026-11-15', currency: 'INR', budget: 42000, color: '#f2a172' },
    { id: 'nepal', name: 'Nepal', country: 'Nepal', flag: '🇳🇵', startDate: '2026-11-16', endDate: '2026-12-05', currency: 'NPR', budget: 28000, color: '#bc9df3' },
    { id: 'thailand', name: 'Thailand', country: 'Thailand', flag: '🇹🇭', startDate: '2026-12-06', endDate: '2027-01-06', currency: 'THB', budget: 38000, color: '#7bbda7' },
  ],
  expenses: [
    expense('e-1', 'Hostel in Chiang Mai', 540, 'THB', 54, 'thailand', 'Accommodation', 'Travel card', 0),
    expense('e-2', 'Khao soi & iced tea', 185, 'THB', 19, 'thailand', 'Food & drink', 'Cash', 0),
    expense('e-3', 'Scooter rental', 250, 'THB', 25, 'thailand', 'Transport', 'Cash', 1),
    expense('e-4', 'Doi Suthep day trip', 890, 'THB', 90, 'thailand', 'Activities', 'Travel card', 1),
    expense('e-5', 'Night train to Chiang Mai', 1450, 'THB', 146, 'thailand', 'Transport', 'Travel card', 2),
    expense('e-6', 'Street food market', 320, 'THB', 32, 'thailand', 'Food & drink', 'Cash', 2),
    expense('e-7', 'Laundry', 120, 'THB', 12, 'thailand', 'Other', 'Cash', 3),
    expense('e-8', 'SIM card — 30 days', 399, 'THB', 40, 'thailand', 'SIM & data', 'Credit card', 4),
    expense('e-9', 'Pokhara guesthouse', 2200, 'NPR', 58, 'nepal', 'Accommodation', 'Cash', 18),
    expense('e-10', 'Annapurna permit', 3000, 'NPR', 79, 'nepal', 'Activities', 'Cash', 21),
    expense('e-11', 'Delhi to Kathmandu flight', 6400, 'INR', 270, 'nepal', 'Flights & ferries', 'Credit card', 25),
    expense('e-12', 'Rishikesh riverside stay', 1800, 'INR', 76, 'india', 'Accommodation', 'Travel card', 35),
    expense('e-13', 'Tuk-tuk to the ghats', 360, 'INR', 15, 'india', 'Transport', 'Cash', 40),
    expense('e-14', 'Cooking class', 1500, 'INR', 63, 'india', 'Activities', 'Cash', 43),
    expense('e-15', 'Travel insurance', 2100, 'ILS', 2100, 'india', 'Health & visas', 'Credit card', 48),
  ],
}

export const categories: { name: Category; color: string; emoji: string }[] = [
  { name: 'Accommodation', color: '#a78bfa', emoji: '🛏️' },
  { name: 'Food & drink', color: '#fb9a72', emoji: '🍜' },
  { name: 'Transport', color: '#6fa9df', emoji: '🛺' },
  { name: 'Flights & ferries', color: '#55b6a0', emoji: '✈️' },
  { name: 'Activities', color: '#e8b94f', emoji: '⛰️' },
  { name: 'Shopping', color: '#e78bae', emoji: '🛍️' },
  { name: 'SIM & data', color: '#6bbcb9', emoji: '📱' },
  { name: 'Health & visas', color: '#e77d78', emoji: '🩹' },
  { name: 'Nightlife', color: '#8b90da', emoji: '🍻' },
  { name: 'Other', color: '#9aa49f', emoji: '✳️' },
]

export const paymentMethods: PaymentMethod[] = ['Cash', 'Credit card', 'Travel card', 'Transfer']

export const currencySymbols: Record<Currency, string> = {
  ILS: '₪', USD: '$', INR: '₹', NPR: 'रू', THB: '฿', VND: '₫', EUR: '€',
}

export const formatMoney = (value: number, currency: Currency | 'ILS' | 'USD' = 'ILS') =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'VND' ? 0 : 0,
  }).format(value)

export const daysBetween = (start: string, end: string) =>
  Math.max(1, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1)

export const today = new Date().toISOString().slice(0, 10)

export function getActiveDestination(destinations: Destination[], date = today) {
  return destinations.find((destination) => date >= destination.startDate && date <= destination.endDate)
    ?? destinations.find((destination) => date < destination.startDate)
    ?? destinations[destinations.length - 1]
}

export function getHomeRate(currency: Currency, homeCurrency: 'ILS' | 'USD') {
  const ilsPerUnit: Record<Currency, number> = {
    ILS: 1, USD: 3.65, INR: 0.044, NPR: 0.0275, THB: 0.106, VND: 0.000145, EUR: 3.9,
  }
  return homeCurrency === 'ILS' ? ilsPerUnit[currency] : ilsPerUnit[currency] / ilsPerUnit.USD
}
