import { FALLBACK_RATES, roundMoney } from './currencies'
import { addDays, todayISO } from './dates'
import { flagPalette } from './flags'
import type { CategoryId, Destination, Expense, PaymentMethod, Settlement, Trip } from './types'

/** Deterministic PRNG so the seeded trip looks the same on every device. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type City = { name: string; lat: number; lng: number; days: number }
type Item = [title: string, min: number, max: number, method: PaymentMethod, category: CategoryId]
type Extra = {
  day: number; title: string; amount: number; category: CategoryId; method: PaymentMethod
  tags?: string[]; spreadDays?: number; split?: string[]; paidBy?: string; exclude?: boolean; notes?: string
}

interface LegPlan {
  id: string
  currency: string
  cities: City[]
  meals: Item[]
  coffee: Item[]
  stay: (city: City) => [title: string, perNight: number, method: PaymentMethod]
  extras: Extra[]
}

const ME = 'p_me'
const NOA = 'p_noa'
const DANIEL = 'p_daniel'

const PLANS: LegPlan[] = [
  {
    id: 'dst_vietnam',
    currency: 'VND',
    cities: [
      { name: 'Hanoi', lat: 21.0285, lng: 105.8542, days: 4 },
      { name: 'Ha Giang', lat: 22.8233, lng: 104.9836, days: 4 },
      { name: 'Ninh Binh', lat: 20.2506, lng: 105.9745, days: 2 },
      { name: 'Hoi An', lat: 15.8801, lng: 108.338, days: 5 },
      { name: 'Da Lat', lat: 11.9404, lng: 108.4583, days: 3 },
      { name: 'Ho Chi Minh City', lat: 10.7769, lng: 106.7009, days: 4 },
      { name: 'Can Tho', lat: 10.0452, lng: 105.7469, days: 3 },
    ],
    meals: [
      ['Phở Gia Truyền', 50000, 80000, 'cash', 'food'], ['Bánh Mì 25', 30000, 45000, 'cash', 'food'],
      ['Bún Chả Hương Liên', 90000, 160000, 'cash', 'food'], ['Circle K', 40000, 140000, 'apple_pay', 'food'],
      ['Cơm tấm stall', 45000, 70000, 'cash', 'food'], ['Night market food', 80000, 180000, 'cash', 'food'],
    ],
    coffee: [['Cộng Cà Phê', 45000, 75000, 'apple_pay', 'coffee'], ['Highlands Coffee', 55000, 85000, 'apple_pay', 'coffee'], ['Egg coffee – Café Giảng', 35000, 50000, 'cash', 'coffee']],
    stay: (c) => c.name === 'Ha Giang' ? ['Ha Giang homestay', 250000, 'cash'] : [`${c.name} hostel (Hostelworld)`, 420000, 'wise_revolut'],
    extras: [
      { day: 0, title: 'Viettel eSIM 60GB', amount: 250000, category: 'connectivity', method: 'apple_pay' },
      { day: 0, title: 'Vietnam e-visa', amount: 650000, category: 'health', method: 'card' },
      { day: 1, title: 'Grab to Old Quarter', amount: 145000, category: 'transport', method: 'apple_pay' },
      { day: 2, title: 'Water puppet show', amount: 200000, category: 'activities', method: 'cash', split: [ME, NOA] },
      { day: 3, title: 'Sleeper bus to Ha Giang', amount: 450000, category: 'transport', method: 'cash', tags: ['#HaGiangLoop'] },
      { day: 4, title: 'Ha Giang Loop – easy rider + bike', amount: 6800000, category: 'transport', method: 'cash', tags: ['#HaGiangLoop'], spreadDays: 4, split: [ME, NOA, DANIEL], paidBy: DANIEL },
      { day: 5, title: 'Happy water & karaoke', amount: 300000, category: 'nightlife', method: 'cash', tags: ['#HaGiangLoop'], split: [ME, NOA, DANIEL] },
      { day: 6, title: 'Ma Pi Leng boat ride', amount: 150000, category: 'activities', method: 'cash', tags: ['#HaGiangLoop'] },
      { day: 8, title: 'Tràng An boat tour', amount: 250000, category: 'activities', method: 'cash' },
      { day: 10, title: 'Tailor-made linen shirt', amount: 650000, category: 'shopping', method: 'apple_pay' },
      { day: 11, title: 'Cooking class – Hoi An', amount: 750000, category: 'activities', method: 'card', split: [ME, NOA] },
      { day: 13, title: 'Laundry', amount: 60000, category: 'services', method: 'cash' },
      { day: 15, title: 'Canyoning Da Lat', amount: 1200000, category: 'activities', method: 'card', tags: ['#Adventure'] },
      { day: 18, title: 'Cu Chi tunnels tour', amount: 590000, category: 'activities', method: 'card' },
      { day: 19, title: 'Rooftop cocktails', amount: 480000, category: 'nightlife', method: 'apple_pay', split: [ME, NOA], paidBy: NOA },
      { day: 20, title: 'ATM withdrawal fee', amount: 110000, category: 'services', method: 'card' },
      { day: 22, title: 'Cai Rang floating market boat', amount: 400000, category: 'activities', method: 'cash', split: [ME, NOA] },
    ],
  },
  {
    id: 'dst_cambodia',
    currency: 'USD',
    cities: [
      { name: 'Phnom Penh', lat: 11.5564, lng: 104.9282, days: 3 },
      { name: 'Kampot', lat: 10.6104, lng: 104.1815, days: 2 },
      { name: 'Siem Reap', lat: 13.3671, lng: 103.8448, days: 5 },
    ],
    meals: [
      ['Fish amok – Khmer Kitchen', 5, 8, 'cash', 'food'], ['Beef lok lak', 4, 6.5, 'cash', 'food'],
      ['Street noodles', 1.5, 3, 'cash', 'food'], ['Pub Street dinner', 6, 10, 'card', 'food'], ['Circle K', 2, 6, 'apple_pay', 'food'],
    ],
    coffee: [['Brown Coffee', 2.5, 4, 'apple_pay', 'coffee'], ['Iced Khmer coffee', 1, 1.5, 'cash', 'coffee']],
    stay: (c) => [c.name === 'Siem Reap' ? 'Siem Reap boutique hostel' : `${c.name} guesthouse`, c.name === 'Siem Reap' ? 12 : 9, 'cash'],
    extras: [
      { day: 0, title: 'Giant Ibis bus HCMC → Phnom Penh', amount: 25, category: 'transport', method: 'card' },
      { day: 0, title: 'Cambodia e-visa', amount: 36, category: 'health', method: 'card' },
      { day: 0, title: 'Cellcard SIM 30 days', amount: 5, category: 'connectivity', method: 'cash' },
      { day: 1, title: 'Tuk-tuk – Killing Fields', amount: 20, category: 'transport', method: 'cash', split: [ME, NOA] },
      { day: 1, title: 'Tuol Sleng museum entrance', amount: 8, category: 'activities', method: 'cash' },
      { day: 2, title: 'PassApp tuk-tuk', amount: 3, category: 'transport', method: 'apple_pay' },
      { day: 3, title: 'Bus to Kampot', amount: 10, category: 'transport', method: 'cash' },
      { day: 4, title: 'Kampot pepper farm tour', amount: 15, category: 'activities', method: 'cash', split: [ME, NOA], paidBy: NOA },
      { day: 5, title: 'Bus Kampot → Siem Reap', amount: 18, category: 'transport', method: 'cash' },
      { day: 6, title: 'Angkor Wat 3-day pass', amount: 62, category: 'activities', method: 'card', tags: ['#Angkor'] },
      { day: 6, title: 'Angkor tuk-tuk driver (3 days)', amount: 60, category: 'transport', method: 'cash', tags: ['#Angkor'], spreadDays: 3, split: [ME, NOA] },
      { day: 8, title: 'Pub Street beers', amount: 8, category: 'nightlife', method: 'cash', split: [ME, NOA] },
      { day: 9, title: 'Khmer massage', amount: 8, category: 'services', method: 'cash' },
      { day: 9, title: 'Bus Siem Reap → Bangkok', amount: 28, category: 'transport', method: 'card' },
    ],
  },
  {
    id: 'dst_thailand',
    currency: 'THB',
    cities: [
      { name: 'Bangkok', lat: 13.7563, lng: 100.5018, days: 4 },
      { name: 'Koh Tao', lat: 10.0956, lng: 99.8404, days: 5 },
      { name: 'Koh Phangan', lat: 9.7319, lng: 100.0136, days: 5 },
      { name: 'Krabi', lat: 8.0363, lng: 98.8235, days: 4 },
      { name: 'Chiang Mai', lat: 18.7883, lng: 98.9853, days: 7 },
      { name: 'Pai', lat: 19.3589, lng: 98.4407, days: 5 },
    ],
    meals: [
      ['7-Eleven', 45, 185, 'apple_pay', 'food'], ['Pad Thai stall', 50, 90, 'cash', 'food'], ['Night market food', 60, 180, 'cash', 'food'],
      ['Som tam & sticky rice', 60, 120, 'cash', 'food'], ['Tops Market', 200, 600, 'apple_pay', 'food'], ['Beach BBQ', 250, 450, 'cash', 'food'],
    ],
    coffee: [['Café Amazon', 55, 95, 'apple_pay', 'coffee'], ['Starbucks Reserve', 145, 260, 'apple_pay', 'coffee']],
    stay: (c) => c.name === 'Bangkok' ? ['Lub d Bangkok Silom', 780, 'wise_revolut'] : c.name === 'Koh Tao' ? ['Koh Tao beach bungalow', 900, 'wise_revolut'] : [`${c.name} hostel (Agoda)`, 650, 'wise_revolut'],
    extras: [
      { day: 0, title: 'AIS Traveller SIM', amount: 299, category: 'connectivity', method: 'apple_pay' },
      { day: 1, title: 'Grand Palace ticket', amount: 500, category: 'activities', method: 'apple_pay' },
      { day: 1, title: 'Grab to Khao San Road', amount: 120, category: 'transport', method: 'apple_pay' },
      { day: 2, title: 'Chatuchak weekend market', amount: 940, category: 'shopping', method: 'cash', tags: ['#NightMarket'] },
      { day: 2, title: 'Muay Thai at Rajadamnern', amount: 2000, category: 'activities', method: 'card', split: [ME, NOA] },
      { day: 3, title: 'Lomprayah ferry to Koh Tao', amount: 3000, category: 'transport', method: 'card', tags: ['#IslandHopping'], split: [ME, NOA], paidBy: NOA },
      { day: 4, title: 'PADI Open Water course', amount: 11000, category: 'activities', method: 'card', exclude: true, tags: ['#Diving'], notes: 'One-off – excluded from daily average' },
      { day: 6, title: 'Snorkel longtail trip', amount: 700, category: 'activities', method: 'cash', tags: ['#IslandHopping'] },
      { day: 8, title: 'Seatran ferry to Koh Phangan', amount: 1200, category: 'transport', method: 'card', tags: ['#IslandHopping'], split: [ME, NOA] },
      { day: 10, title: 'Full Moon Party buckets', amount: 900, category: 'nightlife', method: 'cash', split: [ME, NOA, DANIEL], paidBy: DANIEL, tags: ['#FullMoon'] },
      { day: 11, title: 'Scooter rental 3 days', amount: 750, category: 'transport', method: 'cash', spreadDays: 3 },
      { day: 12, title: 'Thai massage', amount: 400, category: 'services', method: 'cash' },
    ],
  },
]

export function buildSeed(today = todayISO()) {
  const rnd = mulberry32(20261213)
  const now = Date.now()
  const between = (min: number, max: number) => min + rnd() * (max - min)
  const nice = (v: number, currency: string) => {
    if (currency === 'USD') return Math.max(0.5, Math.round(v * 2) / 2)
    const step = currency === 'VND' ? 5000 : 5
    return Math.max(step, Math.round(v / step) * step)
  }
  const rateFor = (currency: string) => FALLBACK_RATES.ILS / FALLBACK_RATES[currency]

  const legStarts = [addDays(today, -47), addDays(today, -22), addDays(today, -12)]
  const legEnds = [addDays(today, -23), addDays(today, -13), addDays(today, 17)]
  const tripStart = addDays(today, -48)

  const trip: Trip = {
    id: 'trip',
    name: 'הטיול הגדול - מזרח אסיה',
    startDate: tripStart,
    endDate: legEnds[2],
    homeCurrency: 'ILS',
    totalBudget: 11500,
    people: [
      { id: ME, name: 'Uri', color: '#19D3C5' },
      { id: NOA, name: 'Noa', color: '#FF7AB8' },
      { id: DANIEL, name: 'Daniel', color: '#5CB8FF' },
    ],
    meId: ME,
    rateOverrides: {},
    customCategories: [],
    updatedAt: now,
  }

  const budgetDest = (amount: number, currency: string) => ({ budgetAmount: Math.round(amount * rateFor(currency)), budgetInput: { amount, currency } })
  const destinations: Destination[] = [
    { id: 'dst_vietnam', name: 'Vietnam', countryCode: 'VN', flag: '🇻🇳', gradient: flagPalette('VN')!, startDate: legStarts[0], endDate: legEnds[0], currency: 'VND', budgetMode: 'total', ...budgetDest(22000000, 'VND'), updatedAt: now },
    { id: 'dst_cambodia', name: 'Cambodia', countryCode: 'KH', flag: '🇰🇭', gradient: flagPalette('KH')!, startDate: legStarts[1], endDate: legEnds[1], currency: 'USD', budgetMode: 'total', ...budgetDest(450, 'USD'), updatedAt: now },
    { id: 'dst_thailand', name: 'Thailand', countryCode: 'TH', flag: '🇹🇭', gradient: flagPalette('TH')!, startDate: legStarts[2], endDate: legEnds[2], currency: 'THB', budgetMode: 'total', ...budgetDest(50000, 'THB'), updatedAt: now },
  ]

  const expenses: Expense[] = []
  let n = 0
  type Draft = Omit<Expense, 'id' | 'homeAmount' | 'rate' | 'rateSource' | 'createdAt' | 'updatedAt' | 'tags' | 'excludeFromBudget' | 'source'>
    & Partial<Pick<Expense, 'tags' | 'excludeFromBudget' | 'source'>>
  const push = (e: Draft) => {
    const rate = rateFor(e.currency)
    expenses.push({
      id: `seed_${String(++n).padStart(3, '0')}`,
      homeAmount: roundMoney(e.amount * rate),
      rate,
      rateSource: 'fallback',
      tags: [],
      excludeFromBudget: false,
      source: e.paymentMethod === 'apple_pay' ? 'apple_pay' : 'manual',
      createdAt: now,
      updatedAt: now,
      ...e,
    })
  }
  const jitter = (c: City) => ({ lat: c.lat + (rnd() - 0.5) * 0.02, lng: c.lng + (rnd() - 0.5) * 0.02, label: c.name })
  const clock = (h0: number, h1: number) => {
    const m = Math.floor(between(h0 * 60, h1 * 60))
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  }
  const pair = { [ME]: 1, [NOA]: 1 }

  // Pre-trip one-offs, excluded from daily metrics.
  push({ title: 'Vietnam Airlines TLV ✈ HAN', amount: 2450, currency: 'ILS', date: tripStart, time: '10:12', destinationId: 'dst_vietnam', category: 'flights', paymentMethod: 'card', excludeFromBudget: true, notes: 'Booked 3 months ahead', split: { paidBy: ME, mode: 'equal', shares: pair } })
  push({ title: 'SafetyWing travel insurance', amount: 1240, currency: 'ILS', date: tripStart, time: '21:40', destinationId: 'dst_vietnam', category: 'health', paymentMethod: 'card', excludeFromBudget: true })
  push({ title: 'Decathlon – backpack & gear', amount: 890, currency: 'ILS', date: tripStart, time: '17:05', destinationId: 'dst_vietnam', category: 'shopping', paymentMethod: 'apple_pay', excludeFromBudget: true, tags: ['#Gear'] })

  PLANS.forEach((plan, legIndex) => {
    const start = legStarts[legIndex]
    let dayCursor = 0
    for (const city of plan.cities) {
      const cityStart = addDays(start, dayCursor)
      if (cityStart > today) break
      const [stayTitle, perNight, stayMethod] = plan.stay(city)
      const nights = city.days
      push({
        title: nights > 1 ? `${stayTitle} · ${nights} nights` : stayTitle,
        amount: nice(perNight * nights * between(0.92, 1.08), plan.currency),
        currency: plan.currency,
        date: cityStart,
        time: clock(13, 16),
        destinationId: plan.id,
        category: 'accommodation',
        paymentMethod: stayMethod,
        spreadUntil: nights > 1 ? addDays(cityStart, nights - 1) : undefined,
        location: jitter(city),
        tags: city.name === 'Ha Giang' ? ['#HaGiangLoop'] : [],
        split: { paidBy: rnd() > 0.5 ? ME : NOA, mode: 'equal', shares: pair },
      })
      for (let d = 0; d < city.days; d++) {
        const date = addDays(cityStart, d)
        if (date > today) break
        if (rnd() < 0.7) {
          const [title, min, max, method, category] = plan.coffee[Math.floor(rnd() * plan.coffee.length)]
          push({ title, amount: nice(between(min, max), plan.currency), currency: plan.currency, date, time: clock(7, 10), destinationId: plan.id, category, paymentMethod: method, location: jitter(city) })
        }
        const count = date === today ? 1 : 2 + Math.floor(rnd() * 2)
        for (let k = 0; k < count; k++) {
          const [title, min, max, method, category] = plan.meals[Math.floor(rnd() * plan.meals.length)]
          const shared = rnd() > 0.65
          push({
            title,
            amount: nice(between(min, max) * (shared ? 1.9 : 1), plan.currency),
            currency: plan.currency,
            date,
            time: clock(11 + k * 4, 13 + k * 4),
            destinationId: plan.id,
            category,
            paymentMethod: method,
            location: jitter(city),
            split: shared ? { paidBy: rnd() > 0.5 ? ME : NOA, mode: 'equal', shares: pair } : undefined,
          })
        }
      }
      dayCursor += city.days
    }
    for (const x of plan.extras) {
      const date = addDays(start, x.day)
      if (date > today) continue
      let cityIdx = 0
      let acc = 0
      for (; cityIdx < plan.cities.length; cityIdx++) { acc += plan.cities[cityIdx].days; if (x.day < acc) break }
      const city = plan.cities[Math.min(cityIdx, plan.cities.length - 1)]
      push({
        title: x.title,
        amount: x.amount,
        currency: plan.currency,
        date,
        time: clock(9, 20),
        destinationId: plan.id,
        category: x.category,
        paymentMethod: x.method,
        tags: x.tags ?? [],
        notes: x.notes,
        excludeFromBudget: x.exclude ?? false,
        spreadUntil: x.spreadDays ? addDays(date, x.spreadDays - 1) : undefined,
        location: jitter(city),
        split: x.split ? { paidBy: x.paidBy ?? ME, mode: 'equal', shares: Object.fromEntries(x.split.map((p) => [p, 1])) } : undefined,
      })
    }
  })

  for (const e of expenses) if (e.paymentMethod === 'apple_pay' && !e.cardName) e.cardName = rnd() > 0.5 ? 'Revolut Visa' : 'Max Mastercard'
  expenses.sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')))

  const settlements: Settlement[] = [
    { id: 'seed_settle_1', from: NOA, to: ME, amount: 450, date: legStarts[1], updatedAt: now },
  ]

  return { trip, destinations, expenses, settlements }
}
