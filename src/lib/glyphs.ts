import type { BuiltinCategoryId } from './types'

/** Extra icons for custom categories (drawn with lucide), on top of the built-in category glyphs. */
export const EXTRA_GLYPHS = [
  'store', 'cart', 'pizza', 'sandwich', 'icecream', 'dessert', 'fruit', 'soda', 'beer', 'wine',
  'massage', 'spa', 'yoga', 'fitness', 'pill', 'haircut', 'bath',
  'fees', 'cash', 'receipt', 'atm', 'tip', 'coins', 'wallet', 'bank', 'savings',
  'bus', 'train', 'taxi', 'car', 'bike', 'boat', 'sailboat', 'fuel', 'luggage',
  'hotel', 'tent', 'beach', 'diving', 'ticket', 'camera', 'music', 'film', 'game', 'sun',
  'clothes', 'gift', 'laundry', 'phone', 'wifi', 'book', 'work', 'study', 'pet', 'baby', 'donation', 'home', 'key', 'printer', 'parcel',
] as const
export type ExtraGlyphId = (typeof EXTRA_GLYPHS)[number]
export type GlyphId = BuiltinCategoryId | ExtraGlyphId

/** Icon picker, grouped. */
export const GLYPH_GROUPS: { label: string; glyphs: GlyphId[] }[] = [
  { label: 'Food & drink', glyphs: ['food', 'coffee', 'store', 'cart', 'pizza', 'sandwich', 'fruit', 'icecream', 'dessert', 'soda', 'beer', 'wine', 'nightlife'] },
  { label: 'Wellness', glyphs: ['massage', 'spa', 'yoga', 'fitness', 'health', 'pill', 'haircut', 'bath'] },
  { label: 'Money & fees', glyphs: ['fees', 'cash', 'receipt', 'atm', 'tip', 'coins', 'wallet', 'bank', 'savings'] },
  { label: 'Getting around', glyphs: ['transport', 'flights', 'bus', 'train', 'taxi', 'car', 'bike', 'boat', 'sailboat', 'fuel', 'luggage'] },
  { label: 'Stay & fun', glyphs: ['accommodation', 'hotel', 'tent', 'beach', 'diving', 'activities', 'ticket', 'camera', 'music', 'film', 'game', 'sun'] },
  { label: 'Everything else', glyphs: ['shopping', 'clothes', 'gift', 'laundry', 'connectivity', 'phone', 'wifi', 'book', 'work', 'study', 'pet', 'baby', 'donation', 'home', 'key', 'printer', 'parcel', 'services', 'other'] },
]

/** Picks an icon for a new category from its name (English or Hebrew). */
const NAME_RULES: [GlyphId, RegExp][] = [
  ['store', /7.?eleven|seven|סבן|אילבן|מכולת|family ?mart|lawson|minimarket|convenience/i],
  ['cart', /grocer|supermarket|market|סופר|קניות אוכל|מרקט/i],
  ['massage', /massage|מסא?ז|עיסוי/i],
  ['spa', /spa|ספא|nails|ציפורניים|מניקור|פדיקור/i],
  ['yoga', /yoga|יוגה|meditat|מדיטציה|retreat|ריטריט/i],
  ['fitness', /gym|fitness|workout|train(ing)?|muay|אימונ|כושר|חדר כושר|מואי|ספורט|sport/i],
  ['fees', /fee|commission|עמל|ריבית|charge/i],
  ['atm', /atm|כספומט|משיכ|withdraw/i],
  ['cash', /cash|מזומן|exchange|המר|change/i],
  ['tip', /tip|טיפ|tips/i],
  ['receipt', /bill|invoice|חשבון|קבלה/i],
  ['bank', /bank|בנק/i],
  ['savings', /saving|חיסכון/i],
  ['laundry', /laundry|כביסה|wash/i],
  ['haircut', /hair|barber|תספורת|מספרה|ספר/i],
  ['pill', /pharma|medic|תרופ|בית מרקחת|פארם/i],
  ['diving', /div|snorkel|surf|צלילה|שנורקל|גלישה/i],
  ['beach', /beach|island|חוף|אי /i],
  ['tent', /camp|קמפינג|אוהל/i],
  ['hotel', /hotel|hostel|מלון|הוסטל/i],
  ['bike', /bike|bicycle|scooter|motor|אופנוע|אופניים|קטנוע|טוסטוס/i],
  ['taxi', /taxi|grab|uber|bolt|מונית/i],
  ['bus', /bus|אוטובוס/i],
  ['train', /train|רכבת/i],
  ['boat', /boat|ferry|סירה|מעבורת/i],
  ['fuel', /fuel|gas|petrol|דלק/i],
  ['car', /car rental|השכרת רכב|רכב/i],
  ['luggage', /luggage|baggage|מזוודה|כבודה/i],
  ['ticket', /ticket|entry|כרטיס|כניסה/i],
  ['camera', /photo|camera|צילום/i],
  ['music', /concert|music|הופעה|מוזיקה|party|מסיבה/i],
  ['film', /cinema|movie|קולנוע|סרט/i],
  ['game', /game|משחק/i],
  ['beer', /beer|בירה|bar|בר/i],
  ['wine', /wine|יין/i],
  ['nightlife', /cocktail|קוקטייל/i],
  ['soda', /drink|juice|שתיה|שתייה|מיץ|soda/i],
  ['icecream', /ice ?cream|גלידה/i],
  ['dessert', /dessert|cake|sweet|קינוח|עוגה|מתוק/i],
  ['fruit', /fruit|פירות|פרי/i],
  ['pizza', /pizza|פיצה/i],
  ['sandwich', /snack|sandwich|חטיף|כריך|סנדוויץ/i],
  ['clothes', /cloth|shirt|בגד|ביגוד/i],
  ['gift', /gift|souvenir|מתנ|מזכרת/i],
  ['phone', /phone|טלפון|סים|esim|sim/i],
  ['wifi', /wifi|internet|אינטרנט/i],
  ['book', /book|ספר/i],
  ['work', /work|cowork|עבודה|משרד/i],
  ['study', /course|class|lesson|קורס|שיעור|לימוד/i],
  ['pet', /pet|dog|cat|כלב|חתול/i],
  ['baby', /baby|kid|תינוק|ילד/i],
  ['donation', /donat|charity|תרומ|צדקה/i],
  ['parcel', /post|ship|parcel|דואר|חבילה|משלוח/i],
  ['printer', /print|הדפס/i],
  ['home', /rent|home|שכירות|בית|דירה/i],
  ['key', /key|locker|מפתח|לוקר/i],
]
export function suggestGlyph(name: string): GlyphId | null {
  return NAME_RULES.find(([, re]) => re.test(name))?.[0] ?? null
}
