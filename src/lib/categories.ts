import type { GlyphId } from './glyphs'
import type { BuiltinCategoryId, CategoryId, CustomCategory, PaymentMethod } from './types'

export interface CategoryMeta {
  id: CategoryId
  label: string
  color: string
  glyph: GlyphId
  custom?: boolean
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'accommodation', label: 'Accommodation', color: '#7C5CFF', glyph: 'accommodation' },
  { id: 'food', label: 'Food & Drink', color: '#FF8A1F', glyph: 'food' },
  { id: 'transport', label: 'Transport', color: '#0A84FF', glyph: 'transport' },
  { id: 'flights', label: 'Flights', color: '#38BDF8', glyph: 'flights' },
  { id: 'activities', label: 'Activities & Treks', color: '#22C55E', glyph: 'activities' },
  { id: 'shopping', label: 'Shopping & Gear', color: '#FF3B8D', glyph: 'shopping' },
  { id: 'connectivity', label: 'SIM & Tech', color: '#14C8B4', glyph: 'connectivity' },
  { id: 'health', label: 'Health & Visas', color: '#FF453A', glyph: 'health' },
  { id: 'nightlife', label: 'Nightlife', color: '#C454F5', glyph: 'nightlife' },
  { id: 'coffee', label: 'Coffee', color: '#B9773E', glyph: 'coffee' },
  { id: 'services', label: 'Services', color: '#F7C531', glyph: 'services' },
  { id: 'other', label: 'Misc', color: '#8E8E93', glyph: 'other' },
]

/** Vivid swatches offered for custom categories. */
export const CATEGORY_SWATCHES = [
  '#7C5CFF', '#6366F1', '#0A84FF', '#38BDF8', '#06B6D4', '#14C8B4', '#10B981', '#22C55E', '#84CC16', '#F7C531',
  '#F59E0B', '#FF8A1F', '#FF453A', '#E11D48', '#FF3B8D', '#D946EF', '#C454F5', '#B9773E', '#64748B', '#8E8E93',
]

/** Glossy filled tile for a category colour (light top edge → slightly deeper bottom). */
export const tileBackground = (c: string) =>
  `linear-gradient(150deg, color-mix(in srgb, ${c} 72%, white) 0%, ${c} 55%, color-mix(in srgb, ${c} 82%, black) 100%)`

/** White glyphs on saturated tiles, dark ones on light colours like yellow. */
export function glyphOn(c: string): string {
  const n = parseInt(c.replace('#', '').slice(0, 6), 16)
  if (Number.isNaN(n)) return '#fff'
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.68 ? '#1C1A12' : '#fff'
}

const byId = new Map<string, CategoryMeta>(CATEGORIES.map((c) => [c.id, c]))
// categories renamed in v2 keep resolving for old backups
const LEGACY: Record<string, BuiltinCategoryId> = { groceries: 'food', fees: 'services' }

/** Built-ins with custom categories inserted before "Misc". */
export function allCategories(custom: CustomCategory[] = []): CategoryMeta[] {
  return [...CATEGORIES.slice(0, -1), ...custom.map((c) => ({ ...c, custom: true })), CATEGORIES[CATEGORIES.length - 1]]
}

export function categoryMeta(id: CategoryId, custom: CustomCategory[] = []): CategoryMeta {
  const c = custom.find((x) => x.id === id)
  if (c) return { ...c, custom: true }
  return byId.get(id) ?? byId.get(LEGACY[id] ?? 'other')!
}

export const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'apple_pay', label: 'Apple Pay' },
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Credit/Debit' },
  { id: 'wise_revolut', label: 'Travel Card' },
  { id: 'transfer', label: 'Bank Transfer' },
]
export const paymentLabel = (id: PaymentMethod) => PAYMENT_METHODS.find((p) => p.id === id)?.label ?? id

/** Ordered: first match wins, so more specific rules come first. */
const RULES: [BuiltinCategoryId, RegExp][] = [
  ['flights', /\b(air ?asia|vietjet|vietnam airlines|bamboo airways|cambodia angkor air|thai airways|thai lion|nok ?air|bangkok airways|el ?al|israir|arkia|emirates|qatar airways|turkish airlines|airlines?|airways|flight|airport tax)\b/i],
  ['connectivity', /\b(ais|dtac|true ?move|viettel|vinaphone|mobifone|smart axiata|cellcard|metfone|airalo|holafly|esim|sim ?card|top ?up|data pack|power ?bank|charger|adapter)\b/i],
  ['coffee', /(starbucks|caf[eé]|coffee|highlands|cong caphe|cộng cà phê|trung nguyen|brown caf|espresso|latte|cà phê)/i],
  ['food', /\b(7[- ]?eleven|seven ?eleven|family ?mart|lawson|circle ?k|tops|lotus'?s|big ?c|makro|winmart|supermarket|grocer|mini ?mart|restaurant|bistro|kitchen|noodle|pho|banh mi|bakery|pizza|burger|kfc|mcdonald'?s|food ?panda|grab ?food|lineman|eatery|street food|night market food|amok|lok lak|pad thai|som tam|food)\b/i],
  ['transport', /\b(grab|bolt|be group|xanh sm|uber|indrive|passapp|taxi|tuk[- ]?tuk|songthaew|bts|mrt|metro|rail|train|12go|bus|giant ibis|mekong express|ferry|lomprayah|seatran|songserm|boat|scooter|motorbike|bike rental|petrol|fuel|ptt|shell|caltex|parking|toll)\b/i],
  ['accommodation', /\b(hostel|hotel|resort|guest ?house|homestay|lodge|inn|villa|bungalow|airbnb|agoda|booking\.com|hostelworld|capsule)\b/i],
  ['activities', /\b(tour|trek|trekking|permit|park|museum|temple|wat|angkor|entrance|ticket|klook|get ?your ?guide|viator|diving|dive|snorkel|kayak|rafting|paraglid|cooking class|yoga|muay thai|loop)\b/i],
  ['nightlife', /\b(bar|pub|club|beer|brewery|cocktail|rooftop|chang|tiger|sabai|full moon)\b/i],
  ['health', /\b(pharmacy|pharmacie|boots|watsons|clinic|hospital|doctor|dental|insurance|safety ?wing|visa|immigration|vaccin)\b/i],
  ['services', /\b(atm|withdrawal|bank fee|commission|exchange|forex|laundry|launderette|barber|haircut|salon|massage|spa|tailor|post office|printing|repair|locker)\b/i],
  ['shopping', /\b(uniqlo|h&m|zara|decathlon|north face|mall|central ?world|terminal 21|siam paragon|vincom|aeon|store|shop|boutique|souvenir|market)\b/i],
]

export function guessCategory(text: string | undefined | null): BuiltinCategoryId {
  if (!text) return 'other'
  for (const [id, rx] of RULES) if (rx.test(text)) return id
  return 'other'
}
