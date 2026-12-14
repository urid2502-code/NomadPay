/**
 * Reads TravelSpend "Entries" screenshots (OCR words with positions) into expenses.
 *
 * A TravelSpend row looks like:
 *     [icon]  Title (often Hebrew)                         146.00 ≡
 *             Category • Payment method                     $3.80     ← original currency, only when it differs
 * under day headers such as "Tuesday, 23rd Jun            ₪962.27". The big amount is in the trip's currency.
 * Rows are found by their "Category • Payment" line; the title and the amount are read from the band above it.
 */
import type { BuiltinCategoryId, PaymentMethod } from './types'

export interface OcrWord {
  text: string
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface OcrPage {
  width: number
  /** Screenshot height. Rows in the bottom strip (under TravelSpend's floating buttons and tab bar) are skipped. */
  height?: number
  words: OcrWord[]
}

export interface TravelSpendRow {
  /** yyyy-mm-dd, or '' when the screenshot starts mid-day and no earlier screenshot gave the day. */
  date: string
  title: string
  /** Amount in the TravelSpend trip currency (the big number). */
  amount: number
  /** Amount in the currency actually paid, when TravelSpend shows it (e.g. $3.80). */
  original?: { amount: number; currency: string }
  categoryLabel: string
  category: BuiltinCategoryId
  paymentLabel: string
  paymentMethod: PaymentMethod
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

const CATEGORY_MAP: [RegExp, BuiltinCategoryId][] = [
  [/accommodation|hotel|hostel|lodging|airbnb|rent/i, 'accommodation'],
  [/flight|airline|plane/i, 'flights'],
  [/transport|taxi|uber|grab|bus|train|car|fuel|gas|petrol|parking|ferry|boat|scooter|bike/i, 'transport'],
  [/coffee|cafe/i, 'coffee'],
  [/nightlife|party|alcohol|bar|club/i, 'nightlife'],
  [/food|restaurant|grocer|snack|drink|meal|eat|dining/i, 'food'],
  [/activit|sightseeing|tour|entertainment|museum|ticket|excursion|trek|dive|diving/i, 'activities'],
  [/shopping|gift|souvenir|cloth|gear/i, 'shopping'],
  [/internet|sim|phone|communication|data|wifi|tech/i, 'connectivity'],
  [/health|medical|pharmacy|doctor|insurance|visa/i, 'health'],
  [/fee|charge|laundry|service|tip|bank|atm|commission/i, 'services'],
]

const PAYMENT_MAP: [RegExp, PaymentMethod][] = [
  [/cash/i, 'cash'],
  [/apple\s*pay|mobile|google\s*pay/i, 'apple_pay'],
  [/transfer|bank/i, 'transfer'],
  [/revolut|wise|travel\s*card|prepaid/i, 'wise_revolut'],
  [/card|credit|debit|visa|master/i, 'card'],
]

const PAYMENT_TAIL = /(credit\s*card|debit\s*card|card|cash|bank\s*transfer|transfer|mobile\s*payment|apple\s*pay|google\s*pay|paypal|revolut|wise|other)\s*$/i
const KNOWN_CATEGORY = /^(accommodation|activities|drinks|entertainment|fees\s*&\s*charges|flights|food|general|gifts|groceries|health(care)?|insurance|internet|laundry|other|restaurants|shopping|sightseeing|souvenirs|tours|transportation|transport|coffee|snacks|nightlife|communication|visa)/i

const SYMBOLS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '฿': 'THB', '₪': 'ILS', '₫': 'VND', '¥': 'JPY', '₹': 'INR', '₩': 'KRW', '₱': 'PHP', '₺': 'TRY', '₴': 'UAH', '₦': 'NGN', '₭': 'LAK', '៛': 'KHR', '₨': 'NPR', 'RM': 'MYR', 'Rp': 'IDR' }

/** Fraction of the screenshot height below which TravelSpend's ✦ / + buttons and tab bar cover the list. */
const BOTTOM_CUTOFF = 0.84

const HEBREW = /[֐-׿]/
const clean = (s: string) => s.replace(/[‎‏‪-‮]/g, '').trim()
/** OCR often reads "&" as "8" and the "•" separator as "+", ">", "-" or "·". */
const normalizeMeta = (s: string) => s.replace(/\s8\s/g, ' & ').replace(/\s[+>·•\-–]\s/g, ' • ')

const MONEY = /^([^\d\s-]{0,3})(\d{1,3}(?:[,.\s]\d{3})*[.,]\d{2}|\d+[.,]\d{2})([A-Z]{3})?$/

function parseMoney(text: string): { amount: number; symbol: string } | null {
  const m = MONEY.exec(clean(text).replace(/[≡=]+$/, ''))
  if (!m) return null
  const raw = m[2]
  const decimalSep = raw[raw.length - 3]
  const digits = raw.slice(0, -3).replace(/[^\d]/g, '') + '.' + raw.slice(-2)
  if (decimalSep !== '.' && decimalSep !== ',') return null
  return { amount: Number(digits), symbol: (m[1] || m[3] || '').trim() }
}

function currencyOf(symbol: string): string | null {
  if (!symbol) return null
  if (/^[A-Z]{3}$/.test(symbol)) return symbol
  return SYMBOLS[symbol] ?? null
}

const yc = (w: OcrWord) => (w.y0 + w.y1) / 2
const h = (w: OcrWord) => w.y1 - w.y0

/** Groups words into visual lines (same vertical centre), each sorted left to right. */
function toLines(words: OcrWord[]) {
  const lines: OcrWord[][] = []
  for (const w of [...words].sort((a, b) => yc(a) - yc(b))) {
    const line = lines.find((l) => Math.abs(yc(l[0]) - yc(w)) < Math.max(10, h(l[0]) * 0.45))
    if (line) line.push(w)
    else lines.push([w])
  }
  return lines.map((l) => l.sort((a, b) => a.x0 - b.x0))
}

/** Text of a run of words in reading order (right-to-left when it contains Hebrew). */
function joinWords(words: OcrWord[]) {
  const texts = words.map((w) => ({ ...w, text: clean(w.text) })).filter((w) => w.text)
  const rtl = texts.some((w) => HEBREW.test(w.text))
  texts.sort((a, b) => (rtl ? b.x0 - a.x0 : a.x0 - b.x0))
  return texts.map((w) => w.text).join(' ')
}

/** Year for a day without one: the year whose calendar puts that date on the weekday shown, closest to `ref`. */
export function inferYear(month: number, day: number, weekday: number | null, ref: Date): number {
  const base = ref.getFullYear()
  if (weekday == null) return new Date(base, month, day) > ref ? base - 1 : base
  for (const off of [0, -1, 1, -2, -3, -4, -5, -6, 2]) {
    const y = base + off
    if (new Date(y, month, day).getDay() === weekday) return y
  }
  return base
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export function categoryFor(label: string): BuiltinCategoryId {
  return CATEGORY_MAP.find(([re]) => re.test(label))?.[1] ?? 'other'
}

export function paymentFor(label: string): PaymentMethod {
  return PAYMENT_MAP.find(([re]) => re.test(label))?.[1] ?? 'card'
}

/**
 * Parses one screenshot. `carryDate` is the day in effect at the top of this screenshot (from the previous one),
 * so rows above its first day header still get a date. Returns the rows and the day in effect at the bottom.
 */
export function parseTravelSpendPage(page: OcrPage, carryDate = '', ref = new Date()): { rows: TravelSpendRow[]; lastDate: string; year?: number } {
  const W = page.width
  const lines = toLines(page.words)
  const lineText = (l: OcrWord[]) => clean(l.map((w) => w.text).join(' '))

  // An explicit year anywhere on the page ("Trip ended on 23.06.2026") beats weekday inference.
  const yearMatch = page.words.map((w) => /\b(\d{1,2})[./](\d{1,2})[./](20\d{2})\b/.exec(w.text)).find(Boolean)
  const pageYear = yearMatch ? Number(yearMatch[3]) : undefined

  type Header = { y: number; date: string }
  const headers: Header[] = []
  const headerWords = new Set<OcrWord>()
  for (const l of lines) {
    // Recent days are labelled "Today" / "Yesterday" instead of a weekday and date.
    const rel = /^(today|yesterday)\b/i.exec(lineText(l))
    if (rel) {
      const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - (rel[1].toLowerCase() === 'yesterday' ? 1 : 0))
      headers.push({ y: yc(l[0]), date: iso(d.getFullYear(), d.getMonth(), d.getDate()) })
      for (const w of l) headerWords.add(w)
      continue
    }
    const m = /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*/i.exec(lineText(l))
    if (!m) continue
    const month = MONTHS.indexOf(m[3].toLowerCase())
    const day = Number(m[2])
    if (month < 0 || day < 1 || day > 31) continue
    const weekday = WEEKDAYS.indexOf(m[1].toLowerCase().slice(0, 3))
    const year = pageYear && new Date(pageYear, month, day).getDay() === weekday ? pageYear : inferYear(month, day, weekday, ref)
    headers.push({ y: yc(l[0]), date: iso(year, month, day) })
    for (const w of l) headerWords.add(w) // the day total on the right is not an expense amount
  }

  // Row anchors: the "Category • Payment" line in the text column.
  const anchors: { line: OcrWord[]; y: number; unit: number; categoryLabel: string; paymentLabel: string }[] = []
  for (const l of lines) {
    const textWords = l.filter((w) => w.x0 > W * 0.1 && w.x1 < W * 0.8)
    if (!textWords.length) continue
    const text = normalizeMeta(' ' + joinWords(textWords) + ' ').trim()
    const pay = PAYMENT_TAIL.exec(text)
    const known = KNOWN_CATEGORY.test(text)
    if (!(pay && (known || text.includes('•'))) && !(known && text.includes('•'))) continue
    // Half-covered rows at the bottom are read from the next (overlapping) screenshot instead.
    if (page.height && Math.min(...textWords.map((w) => w.y0)) > page.height * BOTTOM_CUTOFF) continue
    const [cat, ...rest] = text.split('•').map((s) => s.trim())
    const units = textWords.map(h).sort((a, b) => a - b)
    anchors.push({
      line: l,
      y: Math.min(...textWords.map((w) => w.y0)),
      unit: units[Math.floor(units.length / 2)] || 26,
      categoryLabel: cat.replace(/\s*&\s*/g, ' & '),
      paymentLabel: rest.join(' ').trim() || (pay?.[1] ?? ''),
    })
  }

  const rows: TravelSpendRow[] = []
  const used = new Set<OcrWord>(headerWords)
  for (const a of anchors) {
    const u = a.unit
    const inAnchor = new Set(a.line)
    // Title: text-column words in the band just above the anchor line.
    const titleWords = page.words.filter((w) => !inAnchor.has(w) && w.x0 > W * 0.1 && w.x1 < W * 0.8 && w.y0 >= a.y - 3.2 * u && w.y1 <= a.y + 0.2 * u && !parseMoney(w.text))
    const title = joinWords(titleWords).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, '').trim()
    // Amounts on the right: the top one is the trip-currency amount, one with a currency symbol below is the original.
    const money = page.words
      .filter((w) => !used.has(w) && w.x0 > W * 0.55 && yc(w) >= a.y - 2.8 * u && yc(w) <= a.y + 1.8 * u)
      .map((w) => ({ w, m: parseMoney(w.text) }))
      .filter((x): x is { w: OcrWord; m: { amount: number; symbol: string } } => !!x.m && x.m.amount > 0)
      .sort((p, q) => yc(p.w) - yc(q.w))
    const main = money.find((x) => yc(x.w) <= a.y + 0.9 * u)
    if (!main) continue
    used.add(main.w)
    const orig = money.find((x) => x !== main && yc(x.w) > yc(main.w) && currencyOf(x.m.symbol))
    if (orig) used.add(orig.w)
    const header = [...headers].reverse().find((hd) => hd.y < a.y)
    rows.push({
      date: header?.date ?? carryDate,
      title: title || a.categoryLabel,
      amount: main.m.amount,
      original: orig ? { amount: orig.m.amount, currency: currencyOf(orig.m.symbol)! } : undefined,
      categoryLabel: a.categoryLabel,
      category: categoryFor(a.categoryLabel),
      paymentLabel: a.paymentLabel,
      paymentMethod: paymentFor(a.paymentLabel),
    })
  }
  return { rows, lastDate: headers.length ? headers[headers.length - 1].date : carryDate, year: pageYear }
}

export const rowKey = (r: Pick<TravelSpendRow, 'date' | 'title' | 'amount'>) => `${r.date}|${r.title}|${r.amount.toFixed(2)}`

/**
 * Merges the rows of several (overlapping) screenshots. A row that shows up on two screenshots is kept once;
 * identical rows on the same screenshot (two equal coffees on one day) are all kept.
 */
export function mergePages(pages: TravelSpendRow[][]): TravelSpendRow[] {
  const max = new Map<string, number>()
  const first = new Map<string, TravelSpendRow>()
  for (const rows of pages) {
    const counts = new Map<string, number>()
    for (const r of rows) {
      const k = rowKey(r)
      counts.set(k, (counts.get(k) ?? 0) + 1)
      if (!first.has(k)) first.set(k, r)
    }
    for (const [k, n] of counts) max.set(k, Math.max(max.get(k) ?? 0, n))
  }
  const out: TravelSpendRow[] = []
  for (const [k, n] of max) for (let i = 0; i < n; i++) out.push(first.get(k)!)
  return out.sort((a, b) => b.date.localeCompare(a.date))
}
