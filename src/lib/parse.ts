import { guessCategory } from './categories'
import { currencyInfo } from './currencies'
import { addDays, toISODate, todayISO } from './dates'
import type { CategoryId } from './types'

const SYMBOLS: [RegExp, string][] = [
  [/^(?:₪|nis|ils|ש"ח|ש״ח|שח|שקל(?:ים)?)$/i, 'ILS'],
  [/^(?:us\$|usd|\$|dollars?|דולר)$/i, 'USD'],
  [/^(?:€|eur|euros?|יורו)$/i, 'EUR'],
  [/^(?:฿|thb|baht|บาท)$/i, 'THB'],
  [/^(?:₫|vnd|đ|dong)$/i, 'VND'],
  [/^(?:रू|npr|nrs\.?)$/i, 'NPR'],
  [/^(?:₹|inr)$/i, 'INR'],
  [/^(?:₭|lak|kip)$/i, 'LAK'],
  [/^(?:៛|khr|riel)$/i, 'KHR'],
  [/^(?:rp|idr)$/i, 'IDR'],
  [/^(?:rm|myr)$/i, 'MYR'],
  [/^(?:lkr)$/i, 'LKR'],
  [/^(?:₱|php)$/i, 'PHP'],
  [/^(?:¥|jpy|yen)$/i, 'JPY'],
  [/^(?:£|gbp)$/i, 'GBP'],
]

const CURRENCY_TOKEN = String.raw`(?:US\$|NRs\.?|Rs\.?|ש"ח|ש״ח|שח|₪|\$|€|฿|₫|रू|₹|₭|៛|₱|¥|£|\b(?:ILS|NIS|USD|EUR|THB|VND|NPR|INR|LAK|KHR|IDR|MYR|LKR|PHP|JPY|GBP|RM|Rp|baht|dong)\b)`
const NUMBER_TOKEN = String.raw`\d{1,3}(?:[,.\s]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`

export function currencyFromToken(token: string, hint?: string): string | undefined {
  const t = token.trim()
  if (/^rs\.?$/i.test(t)) return hint && ['NPR', 'INR', 'LKR'].includes(hint) ? hint : 'INR'
  for (const [rx, code] of SYMBOLS) if (rx.test(t)) return code
  return undefined
}

/** Parses "1,250.00", "1.250,00", "45.000" (zero-decimal currencies) etc. */
export function parseNumber(raw: string, currency?: string): number | undefined {
  let s = raw.replace(/[\s\u00a0\u202f]/g, '')
  if (!/\d/.test(s)) return undefined
  const hasComma = s.includes(',')
  const hasDot = s.includes('.')
  if (hasComma && hasDot) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (hasComma) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  } else if (hasDot && /^\d{1,3}(\.\d{3})+$/.test(s) && (currency ? currencyInfo(currency).decimals === 0 : s.split('.').length > 2)) {
    s = s.replace(/\./g, '')
  }
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : undefined
}

/** Parses an amount string such as "฿1,250.00" or "THB 1250" or "-12.50 $". */
export function parseAmountString(input: unknown, hintCurrency?: string): { amount?: number; currency?: string } {
  if (typeof input === 'number') return Number.isFinite(input) ? { amount: Math.abs(input) } : {}
  if (typeof input !== 'string') return {}
  const text = input.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c]/g, '').trim()
  const before = new RegExp(`(${CURRENCY_TOKEN})\\s?-?(${NUMBER_TOKEN})`, 'i').exec(text)
  const after = new RegExp(`-?(${NUMBER_TOKEN})\\s?(${CURRENCY_TOKEN})`, 'i').exec(text)
  if (before) {
    const currency = currencyFromToken(before[1], hintCurrency)
    return { amount: parseNumber(before[2], currency), currency }
  }
  if (after) {
    const currency = currencyFromToken(after[2], hintCurrency)
    return { amount: parseNumber(after[1], currency), currency }
  }
  const num = new RegExp(NUMBER_TOKEN).exec(text)
  return num ? { amount: parseNumber(num[0], hintCurrency) } : {}
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function makeDate(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return undefined
  return toISODate(new Date(y, m - 1, d, 12))
}

function inferYear(m: number, d: number, today = todayISO()) {
  const y = Number(today.slice(0, 4))
  const candidate = makeDate(y, m, d)
  // a transaction date in the "future" most likely belongs to last year
  return candidate && candidate > addDays(today, 2) ? y - 1 : y
}

export function parseDateFromText(text: string, today = todayISO()): string | undefined {
  let m = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/.exec(text)
  if (m) return makeDate(+m[1], +m[2], +m[3])
  // day-first (Israeli/European SMS). Dotted dates need a year so "12.50" is never read as a date.
  m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(text) ?? /\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/.exec(text)
  if (m) {
    const d = +m[1]
    const mo = +m[2]
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : inferYear(mo, d, today)
    const r = makeDate(y, mo, d)
    if (r) return r
  }
  m = new RegExp(String.raw`\b(${MONTHS.join('|')})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(20\d{2}))?`, 'i').exec(text)
  if (m) {
    const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1
    return makeDate(m[3] ? +m[3] : inferYear(mo, +m[2], today), mo, +m[2])
  }
  m = new RegExp(String.raw`\b(\d{1,2})\s+(${MONTHS.join('|')})[a-z]*\.?,?(?:\s+(20\d{2}))?`, 'i').exec(text)
  if (m) {
    const mo = MONTHS.indexOf(m[2].toLowerCase()) + 1
    return makeDate(m[3] ? +m[3] : inferYear(mo, +m[1], today), mo, +m[1])
  }
  if (/\b(yesterday)\b|אתמול/i.test(text)) return addDays(today, -1)
  if (/\b(today)\b|היום/i.test(text)) return today
  return undefined
}

export function parseTimeFromText(text: string): string | undefined {
  const m = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?\b/i.exec(text)
  if (!m) return undefined
  let h = +m[1]
  const ap = m[3]?.toLowerCase()
  if (ap === 'pm' && h < 12) h += 12
  if (ap === 'am' && h === 12) h = 0
  if (h > 23 || +m[2] > 59) return undefined
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

const MERCHANT_PATTERNS: RegExp[] = [
  /(?:בבית העסק|בבית עסק|אצל)\s*:?\s*([^\n,]+?)(?=\s*(?:בתאריך|בסך|ב-\d|בכרטיס|\.\s|,|\n|$))/,
  /\bmerchant\s*:?\s*([^\n,]+?)(?=\s*(?:\.\s|,|\n|$))/i,
  /\b(?:at|@)\s+([A-Za-z0-9][A-Za-z0-9&'’\-. *]{1,40}?)(?=\s+(?:on|for|with|using|via|card|was|has|in\s+\d)\b|\s*(?:[.,;]\s|\n|$))/i,
]

const NOISE_LINE = /^(?:apple pay|wallet|transaction|purchase|payment|approved|pending|completed|card|total|amount|status|today|yesterday|latest transactions?)\b/i

function cleanMerchant(s: string) {
  return s.replace(/\s{2,}/g, ' ').replace(/[*#]+\d*$/, '').replace(/^[\s:–-]+|[\s:.–-]+$/g, '').slice(0, 48)
}

export interface ParsedTransaction {
  amount?: number
  currency?: string
  merchant?: string
  date?: string
  time?: string
  cardLast4?: string
  category: CategoryId
  isApplePay: boolean
}

export function parseTransactionText(text: string, hintCurrency?: string, today = todayISO()): ParsedTransaction {
  const flat = text.replace(/\r/g, '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c]/g, '')

  const keyed = new RegExp(`(?:בסך|סכום|amount|total|charged|purchase of|payment of|spent|paid)\\s*:?\\s*([^\\n]{0,24})`, 'i').exec(flat)
  let money = keyed ? parseAmountString(keyed[1], hintCurrency) : {}
  if (!money.amount || !money.currency) {
    const withCurrency = new RegExp(`(?:${CURRENCY_TOKEN})\\s?-?(?:${NUMBER_TOKEN})|-?(?:${NUMBER_TOKEN})\\s?(?:${CURRENCY_TOKEN})`, 'i').exec(flat)
    if (withCurrency) money = parseAmountString(withCurrency[0], hintCurrency)
  }

  let merchant: string | undefined
  for (const rx of MERCHANT_PATTERNS) {
    const m = rx.exec(flat)
    if (m?.[1]?.trim()) { merchant = cleanMerchant(m[1]); break }
  }
  if (!merchant) {
    const line = flat.split('\n').map((l) => l.trim()).find((l) =>
      /[A-Za-z\u0590-\u05FF]{2,}/.test(l) && !NOISE_LINE.test(l) && !parseDateFromText(l, today)
      && !new RegExp(`^(?:${CURRENCY_TOKEN})?\\s?-?(?:${NUMBER_TOKEN})\\s?(?:${CURRENCY_TOKEN})?$`, 'i').test(l))
    if (line) merchant = cleanMerchant(line)
  }

  const card = /(?:ending(?: in)?|המסתיים ב-?|בכרטיס(?:ך)?\s*(?:המסתיים)?\s*ב?-?|\*{2,}|x{2,}|•{2,})\s*(\d{4})\b/i.exec(flat)

  return {
    amount: money.amount,
    currency: money.currency ?? (money.amount ? hintCurrency : undefined),
    merchant,
    date: parseDateFromText(flat, today),
    time: parseTimeFromText(flat),
    cardLast4: card?.[1],
    category: guessCategory(merchant ?? flat),
    isApplePay: /apple\s?pay|wallet/i.test(flat),
  }
}

/**
 * Parses an iOS Shortcuts / ISO timestamp, keeping the phone's local calendar date and time
 * (the offset is ignored on purpose so the expense lands on the day the user experienced).
 */
export function parseTimestamp(input: unknown, now = new Date()): { date: string; time: string } {
  const fmtTime = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (typeof input === 'number' && Number.isFinite(input)) {
    const d = new Date(input < 1e12 ? input * 1000 : input)
    return { date: toISODate(d), time: fmtTime(d) }
  }
  if (typeof input === 'string' && input.trim()) {
    const s = input.trim()
    const iso = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s)
    if (iso) return { date: iso[1], time: iso[2] ? `${iso[2]}:${iso[3]}` : fmtTime(now) }
    const date = parseDateFromText(s, toISODate(now))
    if (date) return { date, time: parseTimeFromText(s) ?? fmtTime(now) }
    const parsed = Date.parse(s.replace(/\s+at\s+/i, ' '))
    if (Number.isFinite(parsed)) {
      const d = new Date(parsed)
      return { date: toISODate(d), time: fmtTime(d) }
    }
  }
  return { date: toISODate(now), time: fmtTime(now) }
}
