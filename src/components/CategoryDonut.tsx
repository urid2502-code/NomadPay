'use client'

import { RollingText } from './RollingText'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { costOf, live } from '@/lib/budget'
import { useCategories } from '@/lib/client/hooks'
import { useApp, useT } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { formatDay } from '@/lib/dates'
import type { CategoryId, Expense } from '@/lib/types'
import { CategoryTile } from './CategoryIcon'
import { Flag } from './Flag'

const W = 340
const H = 290
const CX = W / 2
const CY = H / 2
const R = 88 // outer radius
const r = 52 // inner radius
const GAP = 1.4 // degrees between slices
const LABEL_MIN = 0.04 // slices under 4% get no badge (the list below still shows them)

const rad = (deg: number) => ((deg - 90) * Math.PI) / 180 // 0° = 12 o'clock, clockwise
const pt = (radius: number, deg: number) => [CX + radius * Math.cos(rad(deg)), CY + radius * Math.sin(rad(deg))] as const

function slicePath(a0: number, a1: number) {
  const large = a1 - a0 > 180 ? 1 : 0
  const [x0, y0] = pt(R, a0)
  const [x1, y1] = pt(R, a1)
  const [x2, y2] = pt(r, a1)
  const [x3, y3] = pt(r, a0)
  return `M${x0} ${y0} A${R} ${R} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r} ${r} 0 ${large} 0 ${x3} ${y3} Z`
}

/** Big donut with an icon + percentage badge per slice, then every category with its amount. */
export function CategoryDonut({ data, home, expenses, meId }: { data: { category: CategoryId; value: number }[]; home: string; expenses: Expense[]; meId?: string }) {
  const cats = useCategories()
  const t = useT()
  const [expanded, setExpanded] = useState(false)
  // Tapping a category (in the list or on the ring) opens what was in it.
  const [openCat, setOpenCat] = useState<CategoryId | null>(null)
  const byCat = useMemo(() => {
    const m = new Map<CategoryId, { e: Expense; cost: number }[]>()
    for (const e of live(expenses)) {
      const cost = costOf(e, meId)
      if (!cost) continue
      if (!m.has(e.category)) m.set(e.category, [])
      m.get(e.category)!.push({ e, cost })
    }
    for (const list of m.values()) list.sort((a, b) => b.cost - a.cost)
    return m
  }, [expenses, meId])
  const toggle = (c: CategoryId) => {
    setOpenCat((o) => (o === c ? null : c))
    if (slicesRank(c) >= 3) setExpanded(true)
  }
  const slicesRank = (c: CategoryId) => data.findIndex((d) => d.category === c)
  const total = data.reduce((s, c) => s + c.value, 0)
  if (!total) return <p className="py-10 text-center text-sm text-muted">{t('No expenses yet')}</p>

  // Slices (a full ring when there is only one).
  let at = 0
  const slices = data.map((c) => {
    const span = (c.value / total) * 360
    const s = { ...c, a0: at, a1: at + span, pct: c.value / total, color: cats.meta(c.category).color }
    at += span
    return s
  })
  const gap = slices.length > 1 ? GAP : 0

  // Badges outside the ring, nudged outwards when two would overlap.
  const placed: { x: number; y: number }[] = []
  const badges = slices.filter((s) => s.pct >= LABEL_MIN).map((s) => {
    const mid = (s.a0 + s.a1) / 2
    let dist = R + 34
    let [x, y] = pt(dist, mid)
    while (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 34) && dist < R + 80) {
      dist += 12
      ;[x, y] = pt(dist, mid)
    }
    placed.push({ x, y })
    const [lx0, ly0] = pt(R + 2, mid)
    const [lx1, ly1] = pt(dist - 15, mid)
    const right = Math.cos(rad(mid)) >= -0.15 // text on the outer side of the badge
    return { ...s, x, y, lx0, ly0, lx1, ly1, right }
  })

  return (
    <div>
      <div className="relative mx-auto w-full max-w-[340px]" style={{ aspectRatio: `${W} / ${H}` }} dir="ltr">
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible">
          {slices.length === 1 ? (
            <motion.circle
              cx={CX} cy={CY} r={(R + r) / 2} fill="none" stroke={slices[0].color} strokeWidth={R - r}
              initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} style={{ transformOrigin: `${CX}px ${CY}px` }}
            />
          ) : (
            slices.map((s, i) => (
              <motion.path
                key={s.category} d={slicePath(s.a0 + gap / 2, Math.max(s.a0 + gap / 2 + 0.01, s.a1 - gap / 2))} fill={s.color}
                onClick={() => toggle(s.category)} className="cursor-pointer"
                initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: openCat && openCat !== s.category ? 0.45 : 1, scale: 1 }}
                transition={{ delay: i * 0.05, type: 'spring', stiffness: 160, damping: 20 }}
                style={{ transformOrigin: `${CX}px ${CY}px` }}
              />
            ))
          )}
          {/* A soft inner rim, for depth */}
          <circle cx={CX} cy={CY} r={r + 5} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth={10} />
          {badges.map((b) => (
            <motion.line
              key={b.category} x1={b.lx0} y1={b.ly0} x2={b.lx1} y2={b.ly1} stroke={b.color} strokeWidth={2} strokeLinecap="round"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}
            />
          ))}
        </svg>

        {badges.map((b) => (
          <motion.div
            key={b.category}
            className={`absolute flex -translate-y-1/2 items-center gap-1 ${b.right ? '' : 'flex-row-reverse'}`}
            style={{ top: `${(b.y / H) * 100}%`, ...(b.right ? { left: `calc(${(b.x / W) * 100}% - 15px)` } : { right: `calc(${((W - b.x) / W) * 100}% - 15px)` }) }}
            initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3, type: 'spring', stiffness: 260, damping: 18 }}
          >
            <CategoryTile color={b.color} glyph={cats.meta(b.category).glyph} className="size-[30px] rounded-full" glyphClass="size-4" />
            <span className="num whitespace-nowrap text-[15px] font-extrabold">
              {Math.round(b.pct * 100)}<span className="text-[11px] font-bold">%</span>
            </span>
          </motion.div>
        ))}

        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted">{t('Total')}</div>
            <div className="num text-base font-extrabold"><RollingText text={formatMoney(total, home, { compact: true })} /></div>
          </div>
        </div>
      </div>

      <div className="mt-1 divide-y divide-line">
        {slices.slice(0, 3).map((s) => <ListRow key={s.category} s={s} home={home} items={byCat.get(s.category) ?? []} open={openCat === s.category} onToggle={() => toggle(s.category)} />)}
        <AnimatePresence initial={false}>
          {expanded && slices.slice(3).map((s) => (
            <motion.div key={s.category} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <ListRow s={s} home={home} items={byCat.get(s.category) ?? []} open={openCat === s.category} onToggle={() => toggle(s.category)} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {slices.length > 3 && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 flex w-full items-center justify-center gap-1 rounded-xl py-2.5 text-sm font-semibold text-aurora active:bg-surface-2"
        >
          {expanded ? t('Show less') : t('Read more ({n})', { n: slices.length - 3 })}
          <ChevronDown className={`size-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}
    </div>
  )
}

const FIRST = 8

function ListRow({ s, home, items, open, onToggle }: {
  s: { category: CategoryId; value: number; pct: number; color: string }; home: string
  items: { e: Expense; cost: number }[]; open: boolean; onToggle: () => void
}) {
  const cats = useCategories()
  const t = useT()
  const [all, setAll] = useState(false)
  const [whole, cents] = formatMoney(s.value, home, { decimals: 2 }).split(/\.(?=\d+$)/)
  const shown = all ? items : items.slice(0, FIRST)
  return (
    <div>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3.5 py-2.5 text-start active:opacity-70">
        <CategoryTile color={s.color} glyph={cats.meta(s.category).glyph} className="size-11 rounded-full" glyphClass="size-5" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{cats.meta(s.category).label}</div>
          <div className="num text-xs text-muted">{Math.round(s.pct * 100)}% · {t('{n} expenses', { n: items.length })}</div>
        </div>
        <div className="num shrink-0 text-[15px] font-semibold">
          {whole}{cents && <span className="text-xs text-muted">.{cents}</span>}
        </div>
        <ChevronDown className={`size-4 shrink-0 text-faint transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 40 }}
            className="overflow-hidden"
          >
            <div className="mb-2.5 overflow-hidden rounded-2xl bg-surface-2" style={{ boxShadow: `inset 3px 0 0 ${s.color}` }}>
              {shown.map(({ e, cost }) => <DetailRow key={e.id} e={e} cost={cost} home={home} label={cats.meta(s.category).label} />)}
              {items.length > FIRST && (
                <button onClick={() => setAll((v) => !v)} className="w-full py-2.5 text-center text-xs font-bold text-aurora active:bg-surface-3">
                  {all ? t('Show less') : t('Show all ({n})', { n: items.length })}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** One expense inside an opened category: what, when, where, and your cost. Tap to open it. */
function DetailRow({ e, cost, home, label }: { e: Expense; cost: number; home: string; label: string }) {
  const dest = useApp((st) => (e.destinationId ? st.destinations.find((d) => d.id === e.destinationId) : undefined))
  const openSheet = useApp((st) => st.openSheet)
  const date = e.spreadUntil ? `${formatDay(e.date)} – ${formatDay(e.spreadUntil)}` : formatDay(e.date)
  return (
    <button onClick={() => openSheet({ expenseId: e.id })} className="flex w-full items-center gap-2.5 border-b border-line px-3.5 py-2.5 text-start last:border-b-0 active:bg-surface-3">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold" dir="auto">{e.title || label}</div>
        <div className="num flex items-center gap-1.5 truncate text-[11px] text-muted">
          {dest && <Flag d={dest} size="xs" />}<span className="truncate">{date}</span>
        </div>
      </div>
      <div className="num shrink-0 text-end">
        <div className="text-sm font-semibold">{formatMoney(cost, home, { decimals: 2 })}</div>
        {e.currency !== home && <div className="text-[11px] text-muted">{formatMoney(e.amount, e.currency)}</div>}
      </div>
      <ChevronRight className="size-3.5 shrink-0 text-faint rtl:rotate-180" />
    </button>
  )
}
