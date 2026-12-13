import { guessCategory, CATEGORIES, PAYMENT_METHODS } from './categories'
import { CURRENCIES, rateToHome, roundMoney } from './currencies'
import { currentDestination, destinationForDate } from './budget'
import { currencyFromToken, parseAmountString, parseTimestamp, parseTransactionText } from './parse'
import type { CategoryId, Destination, Expense, HomeCurrency, PaymentMethod, RatesTable, Trip } from './types'

export interface ApplePayPayload {
  amount?: unknown
  currency?: unknown
  merchant?: unknown
  card_name?: unknown
  timestamp?: unknown
  category?: unknown
  payment_method?: unknown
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

// Hebrew iPhones wrap amounts like "‏45.90 ₪" in invisible direction marks.
const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c]/g

const FIELD_ALIASES: Record<keyof ApplePayPayload, string[]> = {
  amount: ['amount', 'sum', 'price', 'total', 'value', 'סכום', 'מחיר', 'סהכ'],
  currency: ['currency', 'מטבע'],
  merchant: ['merchant', 'merchantname', 'name', 'store', 'shop', 'business', 'description', 'סוחר', 'ביתעסק', 'עסק', 'שם', 'תיאור'],
  card_name: ['cardname', 'card', 'cardorpass', 'pass', 'wallet', 'כרטיס'],
  timestamp: ['timestamp', 'date', 'time', 'datetime', 'תאריך', 'זמן'],
  category: ['category', 'קטגוריה'],
  payment_method: ['paymentmethod', 'method', 'אמצעיתשלום'],
  notes: ['notes', 'note', 'הערות', 'הערה'],
  lat: ['lat', 'latitude'],
  lng: ['lng', 'lon', 'long', 'longitude'],
}
const fieldKey = (k: string) => k.toLowerCase().replace(/[\s_\-."'״׳]/g, '')
const FIELD_BY_KEY = new Map<string, keyof ApplePayPayload>(
  (Object.entries(FIELD_ALIASES) as [keyof ApplePayPayload, string[]][]).flatMap(([field, keys]) => keys.map((k) => [k, field] as const)),
)

/**
 * Makes whatever an iOS Shortcut sends usable: JSON with English/Hebrew/any-case keys, form fields, query params,
 * or the raw transaction as plain text (e.g. Request Body → File → Shortcut Input). Returns null if nothing is there.
 */
export function normalizeApplePayPayload(raw: unknown, hintCurrency?: string): ApplePayPayload | null {
  if (typeof raw === 'string') {
    const text = raw.replace(BIDI, '').trim()
    if (!text) return null
    try {
      return normalizeApplePayPayload(JSON.parse(text), hintCurrency)
    } catch {
      const p = parseTransactionText(text, hintCurrency)
      return p.amount ? { amount: p.amount, currency: p.currency, merchant: p.merchant } : { amount: text }
    }
  }
  if (typeof raw === 'number') return { amount: raw }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: ApplePayPayload = {}
  const loose: string[] = []
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const value = typeof v === 'string' ? v.replace(BIDI, '').trim() : v
    const field = FIELD_BY_KEY.get(fieldKey(k))
    if (field && out[field] === undefined && value !== '' && value !== null) out[field] = value
    else if (typeof value === 'string' && value) loose.push(value)
  }
  // No recognisable amount key: look for an amount anywhere in the values (e.g. the whole transaction as one field).
  if (out.amount === undefined && loose.length) {
    const p = parseTransactionText(loose.join('\n'), hintCurrency)
    if (p.amount) {
      out.amount = p.amount
      out.currency ??= p.currency
      out.merchant ??= p.merchant
    }
  }
  return out
}

function normalizeCurrency(v: unknown, hint?: string): string | undefined {
  const s = str(v, 12)
  if (!s) return undefined
  const upper = s.toUpperCase()
  if (CURRENCIES.some((c) => c.code === upper) || /^[A-Z]{3}$/.test(upper)) return upper
  return currencyFromToken(s, hint)
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Accepts an id ("food") or a label ("Food & Drink") so iOS Shortcut menus can send what they display. */
function matchCategory(v: unknown): CategoryId | undefined {
  const k = key(str(v, 40))
  if (!k) return undefined
  return CATEGORIES.find((c) => key(c.id) === k || key(c.label) === k || (k.length >= 3 && key(c.label).startsWith(k)))?.id
}

const PAYMENT_ALIASES: Record<string, PaymentMethod> = { creditcard: 'card', debit: 'card', debitcard: 'card', credit: 'card', wise: 'wise_revolut', revolut: 'wise_revolut', bank: 'transfer' }

function matchPayment(v: unknown): PaymentMethod | undefined {
  const k = key(str(v, 40))
  if (!k) return undefined
  return PAYMENT_METHODS.find((p) => key(p.id) === k || key(p.label) === k)?.id ?? PAYMENT_ALIASES[k]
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

  // Without a payment_method this is a Wallet tap; with one it's a manual quick add (e.g. lock-screen Shortcut).
  const method = matchPayment(payload.payment_method) ?? 'apple_pay'
  const requested = matchCategory(payload.category)
  const rawMerchant = str(payload.merchant)
  const category: CategoryId = requested ?? guessCategory(rawMerchant)
  const merchant = rawMerchant
    || (payload.payment_method !== undefined ? CATEGORIES.find((c) => c.id === category)!.label : 'Apple Pay purchase')
  const lat = Number(payload.lat)
  const lng = Number(payload.lng)
  const cardName = method === 'apple_pay' || method === 'card' || method === 'wise_revolut' ? str(payload.card_name, 40) || undefined : undefined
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
    paymentMethod: method,
    source: payload.payment_method === undefined ? 'apple_pay' : 'manual',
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
