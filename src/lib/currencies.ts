import type { HomeCurrency, RatesTable } from './types'

export interface CurrencyInfo {
  code: string
  symbol: string
  name: string
  decimals: number
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'ILS', symbol: '₪', name: 'Israeli Shekel', decimals: 2 },
  { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  { code: 'THB', symbol: '฿', name: 'Thai Baht', decimals: 2 },
  { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', decimals: 0 },
  { code: 'NPR', symbol: 'रू', name: 'Nepalese Rupee', decimals: 2 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  { code: 'LAK', symbol: '₭', name: 'Lao Kip', decimals: 0 },
  { code: 'KHR', symbol: '៛', name: 'Cambodian Riel', decimals: 0 },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', decimals: 0 },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', decimals: 2 },
  { code: 'LKR', symbol: 'Rs', name: 'Sri Lankan Rupee', decimals: 2 },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
]

const byCode = new Map(CURRENCIES.map((c) => [c.code, c]))

export function currencyInfo(code: string): CurrencyInfo {
  return byCode.get(code) ?? { code, symbol: code, name: code, decimals: 2 }
}

/** Indicative offline fallback, units per 1 USD. Replaced by live rates when online. */
export const FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  ILS: 3.3,
  EUR: 0.86,
  THB: 32.4,
  VND: 26300,
  NPR: 141,
  INR: 88.2,
  LAK: 21700,
  KHR: 4010,
  IDR: 16650,
  MYR: 4.2,
  LKR: 301,
  PHP: 58.5,
  JPY: 154,
  GBP: 0.76,
}

export function fallbackTable(): RatesTable {
  return { base: 'USD', rates: { ...FALLBACK_RATES }, fetchedAt: 0, source: 'fallback' }
}

/** Home-currency value of one unit of `from`. */
export function rateToHome(
  from: string,
  home: HomeCurrency,
  table: RatesTable,
  overrides: Record<string, number> = {},
): { rate: number; source: 'live' | 'cached' | 'fallback' | 'manual' } {
  if (from === home) return { rate: 1, source: table.source }
  const unit = (code: string) => overrides[code] ?? table.rates[code] ?? FALLBACK_RATES[code]
  const fromPerUsd = unit(from)
  const homePerUsd = unit(home)
  if (!fromPerUsd || !homePerUsd) return { rate: 1, source: 'fallback' }
  const manual = overrides[from] !== undefined || overrides[home] !== undefined
  const source = manual ? 'manual' : table.rates[from] !== undefined ? table.source : 'fallback'
  return { rate: homePerUsd / fromPerUsd, source }
}

export function roundMoney(value: number, decimals = 2) {
  const f = 10 ** decimals
  return Math.round(value * f) / f
}

export function formatMoney(value: number, code: string, opts: { compact?: boolean; decimals?: number; sign?: boolean } = {}) {
  const info = currencyInfo(code)
  const abs = Math.abs(value)
  const decimals = opts.decimals ?? (abs >= 100 || info.decimals === 0 ? 0 : abs % 1 === 0 ? 0 : 2)
  const num = opts.compact && abs >= 10000
    ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(abs)
    : new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(abs)
  const sign = value < 0 ? '−' : opts.sign && value > 0 ? '+' : ''
  // LRI…PDI isolate keeps "−₪1,234" in LTR order inside Hebrew (RTL) text.
  return `\u2066${sign}${info.symbol}${num}\u2069`
}
