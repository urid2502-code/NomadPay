'use client'

import {
  Apple, Baby, Banknote, Bath, Beer, Bike, BookOpen, Briefcase, Camera, CarFront, CarTaxiFront, Coins, Cookie, CreditCard, CupSoda,
  Dumbbell, Film, Flower2, Fuel, Gamepad2, Gift, GraduationCap, HandCoins, HandHeart, Heart, Hotel, House, IceCreamCone, KeyRound,
  Landmark, Luggage, type LucideIcon, Music, Package, PawPrint, Percent, PiggyBank, Pill, Pizza, Printer, Receipt, Sailboat,
  Sandwich, Scissors, Shirt, Ship, ShoppingCart, Smartphone, Sparkles, Store, Sun, Tent, Ticket, TrainFront, TreePalm, Bus, WashingMachine,
  Wallet, Waves, Wifi, Wine,
} from 'lucide-react'
import { useCategories } from '@/lib/client/hooks'
import { glyphOn, tileBackground } from '@/lib/categories'
import type { ExtraGlyphId, GlyphId } from '@/lib/glyphs'
import type { BuiltinCategoryId, CategoryId } from '@/lib/types'

const EXTRA: Record<ExtraGlyphId, LucideIcon> = {
  store: Store, cart: ShoppingCart, pizza: Pizza, sandwich: Sandwich, icecream: IceCreamCone, dessert: Cookie, fruit: Apple, soda: CupSoda,
  beer: Beer, wine: Wine,
  massage: HandHeart, spa: Sparkles, yoga: Flower2, fitness: Dumbbell, pill: Pill, haircut: Scissors, bath: Bath,
  fees: Percent, cash: Banknote, receipt: Receipt, atm: CreditCard, tip: HandCoins, coins: Coins, wallet: Wallet, bank: Landmark, savings: PiggyBank,
  bus: Bus, train: TrainFront, taxi: CarTaxiFront, car: CarFront, bike: Bike, boat: Ship, sailboat: Sailboat, fuel: Fuel, luggage: Luggage,
  hotel: Hotel, tent: Tent, beach: TreePalm, diving: Waves, ticket: Ticket, camera: Camera, music: Music, film: Film, game: Gamepad2, sun: Sun,
  clothes: Shirt, gift: Gift, laundry: WashingMachine, phone: Smartphone, wifi: Wifi, book: BookOpen, work: Briefcase, study: GraduationCap,
  pet: PawPrint, baby: Baby, donation: Heart, home: House, key: KeyRound, printer: Printer, parcel: Package,
}

export const GLYPHS: Record<BuiltinCategoryId, string[]> = {
  accommodation: ['M3 19V6.5', 'M3 15h18v4', 'M21 15v-2.5a3 3 0 0 0-3-3h-7V15', 'M7 12.2a1.7 1.7 0 1 0 0-.01'],
  food: ['M4 12.5h16a8 8 0 0 1-16 0Z', 'M14.5 3 12 10', 'M19 4.5 13.8 10', 'M8 20.5h8'],
  transport: ['M6.5 17.5a2 2 0 1 0 0 .01', 'M17.5 17.5a2 2 0 1 0 0 .01', 'M8.5 17.5h7', 'M4.5 17.5V9a2 2 0 0 1 2-2h6.5l4 5.5h2.5a1 1 0 0 1 1 1v4h-1', 'M13 7v5.5h4'],
  flights: ['M10.2 13.8 3 11.2l1.6-1.6 8 .4 3.9-3.9a2.2 2.2 0 0 1 3.1 3.1l-3.9 3.9.4 8-1.6 1.6-2.6-7.2', 'M6 18l2.2-2.2'],
  activities: ['M2.5 19.5 9.5 7.5l4 6.5 2.5-4 5.5 9.5Z', 'M7.6 10.8 9.5 12l1.9-1.2'],
  shopping: ['M5.5 8h13l-1 12.5h-11Z', 'M9 10.5V6.5a3 3 0 0 1 6 0v4'],
  connectivity: ['M7 3h7.5L18 6.5V21H7Z', 'M10 12.5h5v5h-5Z', 'M12.5 12.5v5'],
  health: ['M12 3 19 6v5.2c0 4.6-3 8.3-7 9.8-4-1.5-7-5.2-7-9.8V6Z', 'M12 9v6', 'M9 12h6'],
  nightlife: ['M5 4.5h14l-7 8Z', 'M12 12.5v7.5', 'M8 20h8', 'M14.5 4.5 16.5 2', 'M8.3 8h7.4'],
  coffee: ['M4.5 9.5h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5Z', 'M15.5 11h1.8a2.4 2.4 0 0 1 0 4.8h-1.9', 'M8 3.5c-.8.9.8 1.9 0 3.3', 'M11.5 3.5c-.8.9.8 1.9 0 3.3', 'M3.5 21.5h14'],
  services: ['M4 17.5h16', 'M5.5 17.5a6.5 6.5 0 0 1 13 0', 'M12 8.5V11', 'M10 7.5h4', 'M3 20.5h18'],
  other: ['M12 3.5v4', 'M12 16.5v4', 'M3.5 12h4', 'M16.5 12h4', 'M6.6 6.6l2.2 2.2', 'M15.2 15.2l2.2 2.2', 'M17.4 6.6l-2.2 2.2', 'M8.8 15.2l-2.2 2.2'],
}

/** Any category icon: a built-in glyph, an extra icon, or "Misc" for one this version doesn't know. */
function Icon({ glyph, className, stroke, strokeWidth }: { glyph: GlyphId; className?: string; stroke: string; strokeWidth: number }) {
  const Extra = EXTRA[glyph as ExtraGlyphId]
  if (Extra) return <Extra className={className} color={stroke} strokeWidth={strokeWidth} aria-hidden />
  const paths = GLYPHS[glyph as BuiltinCategoryId] ?? GLYPHS.other
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {paths.map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

export function Glyph({ glyph, className = 'size-5', color }: { glyph: GlyphId; className?: string; color?: string }) {
  return <Icon glyph={glyph} className={className} stroke={color ?? 'currentColor'} strokeWidth={1.75} />
}

export function CategoryGlyph({ id, className = 'size-5' }: { id: CategoryId; className?: string }) {
  const { meta } = useCategories()
  return <Glyph glyph={meta(id).glyph} className={className} />
}

export function CategoryIcon({ id, size = 'md' }: { id: CategoryId; size?: 'sm' | 'md' | 'lg' }) {
  const { meta } = useCategories()
  const m = meta(id)
  const box = size === 'sm' ? 'size-8 rounded-[10px]' : size === 'lg' ? 'size-12 rounded-2xl' : 'size-10 rounded-xl'
  const glyph = size === 'sm' ? 'size-4' : size === 'lg' ? 'size-6' : 'size-5'
  return <CategoryTile color={m.color} glyph={m.glyph} className={box} glyphClass={glyph} />
}

/** Filled, glossy colour tile with the category glyph — used everywhere a category is shown. */
export function CategoryTile({ color, glyph, className, glyphClass }: { color: string; glyph: GlyphId; className: string; glyphClass: string }) {
  return (
    <span
      className={`${className} grid shrink-0 place-items-center`}
      style={{ background: tileBackground(color), boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 4px 12px -5px ${color}` }}
    >
      <Icon glyph={glyph} className={glyphClass} stroke={glyphOn(color)} strokeWidth={2} />
    </span>
  )
}
