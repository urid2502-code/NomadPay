import type { GlyphId } from './glyphs'

export type HomeCurrency = 'ILS' | 'USD'

export type BuiltinCategoryId =
  | 'accommodation'
  | 'food'
  | 'transport'
  | 'flights'
  | 'activities'
  | 'shopping'
  | 'connectivity'
  | 'health'
  | 'nightlife'
  | 'coffee'
  | 'services'
  | 'other'

/** Built-in id or the id of a user-defined custom category (`cat_…`). */
export type CategoryId = BuiltinCategoryId | (string & {})

export interface CustomCategory {
  id: string
  label: string
  color: string
  /** Icon: a built-in category glyph or one of the extra icons (see lib/glyphs). */
  glyph: GlyphId
}

export type PaymentMethod = 'apple_pay' | 'cash' | 'card' | 'wise_revolut' | 'transfer'

export type ExpenseSource = 'manual' | 'apple_pay' | 'import'

export type SplitMode = 'equal' | 'exact' | 'percent'

export interface Person {
  id: string
  name: string
  color: string
  /** Set when a real NomadPay user joined the group through an invite link. */
  userId?: string
}

export interface Trip {
  id: 'trip'
  name: string
  startDate: string
  endDate: string
  /** No return date yet: the effective end is today (or the last destination's end, if later). */
  openEnded?: boolean
  homeCurrency: HomeCurrency
  totalBudget: number
  people: Person[]
  meId: string
  /** Manual exchange-rate overrides: units of currency per 1 USD. */
  rateOverrides: Record<string, number>
  customCategories?: CustomCategory[]
  /** The user's own order of the category grid (long-press to arrange). Missing ids follow in the default order. */
  categoryOrder?: string[]
  updatedAt: number
}

export interface Destination {
  id: string
  name: string
  countryCode: string
  flag: string
  gradient: [string, string]
  startDate: string
  endDate: string
  currency: string
  budgetMode: 'total' | 'daily'
  /** In home currency. Total for the leg or per-day target depending on budgetMode. */
  budgetAmount: number
  /** What the user typed (e.g. ฿50,000); converted to home currency into `budgetAmount` on save. */
  budgetInput?: { amount: number; currency: string }
  /** Position in the user's own order of the destinations list (drag to reorder). Unset = by date. */
  order?: number
  updatedAt: number
  deleted?: boolean
}

export interface ExpenseSplit {
  paidBy: string
  mode: SplitMode
  /** equal: weight (1 = participates), exact: amount in expense currency, percent: 0-100 */
  shares: Record<string, number>
}

export interface GeoPoint {
  lat: number
  lng: number
  label?: string
}

export interface Expense {
  id: string
  title: string
  amount: number
  currency: string
  /** Amount converted to trip home currency at `rate`. */
  homeAmount: number
  /** Home currency per 1 unit of expense currency. */
  rate: number
  rateSource: 'live' | 'cached' | 'fallback' | 'manual'
  date: string
  time?: string
  destinationId: string | null
  category: CategoryId
  paymentMethod: PaymentMethod
  source: ExpenseSource
  cardName?: string
  tags: string[]
  notes?: string
  receipt?: string
  excludeFromBudget: boolean
  /** Inclusive end date; when set the expense is spread evenly from `date` to `spreadUntil`. */
  spreadUntil?: string
  split?: ExpenseSplit
  location?: GeoPoint
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

export interface Settlement {
  id: string
  from: string
  to: string
  /** In home currency. */
  amount: number
  date: string
  updatedAt: number
  deleted?: boolean
}

export type RecordKind = 'trip' | 'destination' | 'expense' | 'settlement'

export interface SyncRecord {
  id: string
  kind: RecordKind
  updatedAt: number
  deleted?: boolean
  data: Trip | Destination | Expense | Settlement
}

export interface SyncRequest {
  since: number
  changes: SyncRecord[]
}

export interface SyncResponse {
  cursor: number
  changes: SyncRecord[]
}

export interface RatesTable {
  base: 'USD'
  /** Units per 1 USD. */
  rates: Record<string, number>
  fetchedAt: number
  source: 'live' | 'cached' | 'fallback'
}
