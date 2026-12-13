import { guessCategory, CATEGORIES } from './categories'
import { CURRENCIES, rateToHome, roundMoney } from './currencies'
import { currentDestination, destinationForDate } from './budget'
import { currencyFromToken, parseAmountString, parseTimestamp } from './parse'
import type { CategoryId, Destination, Expense, HomeCurrency, RatesTable, Trip } from './types'

export interface ApplePayPayload {
  amount?: unknown
  currency?: unknown
  merchant?: unknown
  card_name?: unknown
  timestamp?: unknown
  category?: unknown
  notes?: unknown
  lat?: unknown
  lng?: unknown
}

export interface ApplePayContext {
  trip: Trip | null
  destinations: Destination[]
  rates: RatesTable
  defaultHome: HomeCurrency
  now?: Date
}

export type ApplePayResult =
  | { ok: true; expense: Expense; message: string }
  | { ok: false; status: number; error: string }

const str = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '')

function normalizeCurrency(v: unknown, hint?: string): string | undefined {
  const s = str(v, 12)
  if (!s) return undefined
  const upper = s.toUpperCase()
  if (CURRENCIES.some((c) => c.code === upper) || /^[A-Z]{3}$/.test(upper)) return upper
  return currencyFromToken(s, hint)
}

/** Deterministic id so a Shortcut that fires twice for the same tap does not create a duplicate. */
function fingerprint(parts: (string | number)[]) {
  let h = 2166136261
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

export function buildApplePayExpense(payload: ApplePayPayload, ctx: ApplePayContext): ApplePayResult {
  const now = ctx.now ?? new Date()
  const when = parseTimestamp(payload.timestamp, now)
  const dest = destinationForDate(ctx.destinations, when.date) ?? currentDestination(ctx.destinations, when.date)

  const parsed = parseAmountString(payload.amount, dest?.currency)
  const amount = parsed.amount
  if (!amount || !Number.isFinite(amount) || amount <= 0) {
    return { ok: false, status: 422, error: 'Could not read a positive "amount" from the payload' }
  }

  const home = ctx.trip?.homeCurrency ?? ctx.defaultHome
  const currency = normalizeCurrency(payload.currency, dest?.currency) ?? parsed.currency ?? dest?.currency ?? home
  const { rate, source } = rateToHome(currency, home, ctx.rates, ctx.trip?.rateOverrides)

  const merchant = str(payload.merchant) || 'Apple Pay purchase'
  const requested = str(payload.category, 20).toLowerCase()
  const category: CategoryId = CATEGORIES.some((c) => c.id === requested) ? (requested as CategoryId) : guessCategory(merchant)
  const lat = Number(payload.lat)
  const lng = Number(payload.lng)
  const cardName = str(payload.card_name, 40) || undefined
  const ts = now.getTime()

  const expense: Expense = {
    id: `ap_${fingerprint([amount, currency, merchant.toLowerCase(), when.date, when.time, cardName ?? ''])}`,
    title: merchant,
    amount: roundMoney(amount),
    currency,
    homeAmount: roundMoney(amount * rate),
    rate,
    rateSource: source === 'manual' ? 'manual' : source,
    date: when.date,
    time: when.time,
    destinationId: dest?.id ?? null,
    category,
    paymentMethod: 'apple_pay',
    source: 'apple_pay',
    cardName,
    tags: [],
    notes: str(payload.notes, 280) || undefined,
    excludeFromBudget: false,
    location: Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) ? { lat, lng, label: merchant } : undefined,
    createdAt: ts,
    updatedAt: ts,
  }

  const cat = CATEGORIES.find((c) => c.id === category)!.label
  const homeSymbol = home === 'ILS' ? '₪' : '$'
  const message = `Logged ${expense.amount.toLocaleString('en-US')} ${currency} → ${homeSymbol}${expense.homeAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })} · ${cat}${dest ? ` · ${dest.name}` : ''}`
  return { ok: true, expense, message }
}
