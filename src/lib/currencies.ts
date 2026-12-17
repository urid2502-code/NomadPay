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
  // More travel currencies, so every country defaults to its own money.
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', decimals: 2 },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimals: 2 },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', decimals: 2 },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2 },
  { code: 'ARS', symbol: 'AR$', name: 'Argentine Peso', decimals: 0 },
  { code: 'CLP', symbol: 'CLP$', name: 'Chilean Peso', decimals: 0 },
  { code: 'COP', symbol: 'COL$', name: 'Colombian Peso', decimals: 0 },
  { code: 'PEN', symbol: 'S/', name: 'Peruvian Sol', decimals: 2 },
  { code: 'BOB', symbol: 'Bs', name: 'Bolivian Boliviano', decimals: 2 },
  { code: 'PYG', symbol: '₲', name: 'Paraguayan Guaraní', decimals: 0 },
  { code: 'UYU', symbol: '$U', name: 'Uruguayan Peso', decimals: 2 },
  { code: 'CRC', symbol: '₡', name: 'Costa Rican Colón', decimals: 0 },
  { code: 'GTQ', symbol: 'Q', name: 'Guatemalan Quetzal', decimals: 2 },
  { code: 'DOP', symbol: 'RD$', name: 'Dominican Peso', decimals: 2 },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', decimals: 2 },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', decimals: 2 },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', decimals: 2 },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone', decimals: 2 },
  { code: 'ISK', symbol: 'kr', name: 'Icelandic Króna', decimals: 0 },
  { code: 'PLN', symbol: 'zł', name: 'Polish Złoty', decimals: 2 },
  { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', decimals: 2 },
  { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', decimals: 0 },
  { code: 'RON', symbol: 'lei', name: 'Romanian Leu', decimals: 2 },
  { code: 'RSD', symbol: 'din', name: 'Serbian Dinar', decimals: 0 },
  { code: 'ALL', symbol: 'L', name: 'Albanian Lek', decimals: 0 },
  { code: 'MKD', symbol: 'den', name: 'Macedonian Denar', decimals: 0 },
  { code: 'BAM', symbol: 'KM', name: 'Bosnian Mark', decimals: 2 },
  { code: 'GEL', symbol: '₾', name: 'Georgian Lari', decimals: 2 },
  { code: 'AMD', symbol: '֏', name: 'Armenian Dram', decimals: 0 },
  { code: 'AZN', symbol: '₼', name: 'Azerbaijani Manat', decimals: 2 },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira', decimals: 2 },
  { code: 'UAH', symbol: '₴', name: 'Ukrainian Hryvnia', decimals: 2 },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', decimals: 2 },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal', decimals: 2 },
  { code: 'QAR', symbol: 'QAR', name: 'Qatari Riyal', decimals: 2 },
  { code: 'OMR', symbol: 'OMR', name: 'Omani Rial', decimals: 3 },
  { code: 'JOD', symbol: 'JD', name: 'Jordanian Dinar', decimals: 2 },
  { code: 'EGP', symbol: 'E£', name: 'Egyptian Pound', decimals: 2 },
  { code: 'MAD', symbol: 'MAD', name: 'Moroccan Dirham', decimals: 2 },
  { code: 'TND', symbol: 'DT', name: 'Tunisian Dinar', decimals: 2 },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimals: 2 },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', decimals: 0 },
  { code: 'TZS', symbol: 'TSh', name: 'Tanzanian Shilling', decimals: 0 },
  { code: 'UGX', symbol: 'USh', name: 'Ugandan Shilling', decimals: 0 },
  { code: 'RWF', symbol: 'FRw', name: 'Rwandan Franc', decimals: 0 },
  { code: 'ETB', symbol: 'Br', name: 'Ethiopian Birr', decimals: 2 },
  { code: 'NAD', symbol: 'N$', name: 'Namibian Dollar', decimals: 2 },
  { code: 'BWP', symbol: 'P', name: 'Botswana Pula', decimals: 2 },
  { code: 'MUR', symbol: 'Rs', name: 'Mauritian Rupee', decimals: 2 },
  { code: 'MGA', symbol: 'Ar', name: 'Malagasy Ariary', decimals: 0 },
  { code: 'XOF', symbol: 'CFA', name: 'West African CFA Franc', decimals: 0 },
  { code: 'XAF', symbol: 'FCFA', name: 'Central African CFA Franc', decimals: 0 },
  { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan', decimals: 2 },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', decimals: 2 },
  { code: 'TWD', symbol: 'NT$', name: 'Taiwan Dollar', decimals: 0 },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0 },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  { code: 'MMK', symbol: 'K', name: 'Myanmar Kyat', decimals: 0 },
  { code: 'MVR', symbol: 'Rf', name: 'Maldivian Rufiyaa', decimals: 2 },
  { code: 'PKR', symbol: 'Rs', name: 'Pakistani Rupee', decimals: 0 },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', decimals: 0 },
  { code: 'BTN', symbol: 'Nu', name: 'Bhutanese Ngultrum', decimals: 2 },
  { code: 'UZS', symbol: "so'm", name: 'Uzbek Som', decimals: 0 },
  { code: 'KZT', symbol: '₸', name: 'Kazakh Tenge', decimals: 0 },
  { code: 'KGS', symbol: 'som', name: 'Kyrgyz Som', decimals: 2 },
  { code: 'MNT', symbol: '₮', name: 'Mongolian Tögrög', decimals: 0 },
  { code: 'FJD', symbol: 'FJ$', name: 'Fijian Dollar', decimals: 2 },
  { code: 'XPF', symbol: '₣', name: 'CFP Franc', decimals: 0 },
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
  AUD: 1.53,
  NZD: 1.74,
  CAD: 1.39,
  MXN: 18.4,
  BRL: 5.4,
  ARS: 1450,
  CLP: 940,
  COP: 3900,
  PEN: 3.4,
  BOB: 6.91,
  PYG: 7100,
  UYU: 40,
  CRC: 505,
  GTQ: 7.67,
  DOP: 63,
  CHF: 0.8,
  SEK: 9.5,
  NOK: 10.1,
  DKK: 6.45,
  ISK: 125,
  PLN: 3.65,
  CZK: 21,
  HUF: 335,
  RON: 4.4,
  RSD: 101,
  ALL: 83,
  MKD: 53,
  BAM: 1.68,
  GEL: 2.7,
  AMD: 385,
  AZN: 1.7,
  TRY: 42,
  UAH: 41.5,
  AED: 3.6725,
  SAR: 3.75,
  QAR: 3.64,
  OMR: 0.385,
  JOD: 0.709,
  EGP: 47.5,
  MAD: 9.2,
  TND: 2.95,
  ZAR: 17.5,
  KES: 129,
  TZS: 2450,
  UGX: 3600,
  RWF: 1450,
  ETB: 155,
  NAD: 17.5,
  BWP: 13.5,
  MUR: 46,
  MGA: 4500,
  XOF: 565,
  XAF: 565,
  CNY: 7.1,
  HKD: 7.78,
  TWD: 31,
  KRW: 1450,
  SGD: 1.3,
  MMK: 2100,
  MVR: 15.4,
  PKR: 281,
  BDT: 122,
  BTN: 88,
  UZS: 12000,
  KZT: 520,
  KGS: 87.4,
  MNT: 3580,
  FJD: 2.27,
  XPF: 103,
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
