'use client'

import { RollingText } from './RollingText'
import { motion, Reorder, useDragControls } from 'framer-motion'
import { ArrowRight, Check } from 'lucide-react'
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { destinationBudget, STATUS_COLOR, summarize } from '@/lib/budget'
import { useAppState, useT } from '@/lib/client/store'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import { orderedLegs } from '@/lib/legOrder'
import type { Destination } from '@/lib/types'
import { Flag } from './Flag'
import { haptic } from './ui'

/**
 * Card background from the destination's flag colours: a deep shade of the main colour with a soft glow of the
 * second colour in the corner. The two hues are never mixed in the middle, which would turn muddy (blue + red → purple).
 */
export function flagBackground(d: Destination, angle = 145) {
  const [a, b] = d.gradient
  return [
    `radial-gradient(120% 95% at 100% 100%, color-mix(in srgb, ${b} 42%, transparent) 0%, transparent 58%)`,
    `radial-gradient(90% 70% at 0% 0%, color-mix(in srgb, ${a} 35%, transparent) 0%, transparent 70%)`,
    `linear-gradient(${angle}deg, color-mix(in srgb, ${a} 58%, #0a0a0b) 0%, color-mix(in srgb, ${a} 28%, #0a0a0b) 100%)`,
  ].join(', ')
}

/**
 * Swipeable, snap-to-card carousel of the trip's countries (Total trip view).
 * Long-press a card to arrange them (same order as the top bar): the cards shrink into tiles that wiggle and
 * follow the finger without lifting it, like apps on the home screen.
 */
export function DestinationCarousel() {
  const { trip, destinations, expenses, setScope, reorderDestinations } = useAppState('trip', 'destinations', 'expenses', 'setScope', 'reorderDestinations')
  const legs = orderedLegs(destinations, 'oldest')
  const t = useT()
  const home = trip.homeCurrency
  const today = todayISO()
  const track = useRef<HTMLDivElement>(null)
  const group = useRef<HTMLDivElement>(null)
  const holding = useRef(false)
  const [index, setIndex] = useState(0)
  const [arranging, setArranging] = useState(false)
  const [draft, setDraft] = useState<string[] | null>(null)
  const byId = new Map(legs.map((d) => [d.id, d]))
  const ids = draft ? [...draft.filter((id) => byId.has(id)), ...legs.filter((d) => !draft.includes(d.id)).map((d) => d.id)] : legs.map((d) => d.id)

  const startIndex = Math.max(0, legs.findIndex((d) => summarize(trip, destinations, expenses, d.id, today).phase === 'active'))
  const cards = () => [...(group.current?.children ?? [])] as HTMLElement[]

  const center = (i: number, smooth = false) => {
    const el = cards()[i]
    const tr = track.current
    if (el && tr) tr.scrollTo({ left: el.offsetLeft - (tr.clientWidth - el.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' })
  }

  // Open on the country you're in now.
  useEffect(() => {
    center(startIndex)
    setIndex(startIndex)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legs.map((d) => d.id).join()])

  // While a card is held, the finger moves the card, not the page (iOS ignores touch-action set mid-gesture).
  useEffect(() => {
    const el = track.current
    if (!el) return
    const stop = (e: TouchEvent) => { if (holding.current) e.preventDefault() }
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [destinations.length > 0])
  // A tap anywhere else ends arranging.
  useEffect(() => {
    if (!arranging) return
    const off = (e: PointerEvent) => { if (!track.current?.parentElement?.contains(e.target as Node)) setArranging(false) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [arranging])
  // Back to full cards: show the one you were on.
  const wasArranging = useRef(false)
  useEffect(() => {
    if (wasArranging.current && !arranging) requestAnimationFrame(() => center(index))
    wasArranging.current = arranging
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arranging])

  const onScroll = () => {
    const el = track.current
    if (!el || arranging) return
    const mid = el.scrollLeft + el.clientWidth / 2
    let best = 0
    let bestDist = Infinity
    cards().forEach((card, i) => {
      const dist = Math.abs(card.offsetLeft + card.clientWidth / 2 - mid)
      if (dist < bestDist) { bestDist = dist; best = i }
    })
    setIndex(best)
  }

  const drop = async () => {
    holding.current = false
    if (!draft) return
    await reorderDestinations(ids)
    setDraft(null)
  }

  if (!destinations.length) return null

  return (
    <div>
      <div
        ref={track} onScroll={onScroll} dir="ltr"
        className={`no-scrollbar relative -mx-4 overflow-x-auto pb-3 pt-1 ${arranging ? 'px-4 pt-3' : 'snap-x snap-mandatory scroll-smooth px-[9%]'}`}
        style={arranging ? undefined : { maskImage: 'linear-gradient(90deg, transparent 0, #000 12%, #000 88%, transparent 100%)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 12%, #000 88%, transparent 100%)' }}
      >
        <Reorder.Group ref={group} as="div" axis="x" values={ids} onReorder={setDraft} className={`flex ${arranging ? 'gap-2.5' : 'gap-3'}`}>
          {ids.map((id, i) => {
            const d = byId.get(id)!
            const s = summarize(trip, destinations, expenses, d.id, today)
            const budget = destinationBudget(d)
            const local = d.budgetInput && d.budgetInput.currency !== home ? d.budgetInput : null
            return (
              <CarouselCard
                key={id} d={d} focused={i === index} arranging={arranging} holding={holding}
                onTap={() => setScope(d.id)} onHold={() => { setIndex(i); setArranging(true) }} onDrop={drop}
              >
                {/* Both faces stay mounted: the node under the finger must not leave the page when the card shrinks,
                    or iOS/Chrome send the rest of the touch to a detached node and the drag is lost. */}
                <div className={`flex-col items-start gap-2 ${arranging ? 'flex' : 'hidden'}`} dir="auto">
                    <Flag d={d} size="lg" className="rounded-md shadow-[0_2px_8px_rgba(0,0,0,0.35)]" />
                    <div className="w-full min-w-0">
                      <div className="truncate text-sm font-bold leading-tight">{d.name}</div>
                      <div className="num truncate text-[11px] text-white/75">{formatMoney(s.spent, home, { compact: true })}</div>
                    </div>
                  </div>
                <div className={arranging ? 'hidden' : undefined}>
                    <div className="relative flex items-center gap-3" dir="auto">
                      <Flag d={d} size="lg" className="rounded-md shadow-[0_2px_8px_rgba(0,0,0,0.35)]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-lg font-bold leading-tight">
                          <span className="truncate">{d.name}</span>
                          {s.phase === 'active' && <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ background: d.gradient[1], color: '#031716' }}>{t('Now')}</span>}
                          {s.phase === 'finished' && <span className="shrink-0 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/80">{t('Done')}</span>}
                        </div>
                        <div className="num mt-0.5 text-xs text-white/70">{formatDay(d.startDate)} – {formatDay(d.endDate)} · {currencyInfo(d.currency).symbol} {d.currency}</div>
                      </div>
                      <ArrowRight className="flip-rtl size-4 shrink-0 text-white/50" />
                    </div>
                    <div className="relative mt-4 flex items-end justify-between" dir="auto">
                      <div>
                        <div className="text-[11px] text-white/70">{t('Spent')}</div>
                        <div className="num text-2xl font-bold leading-tight"><RollingText text={formatMoney(s.spent, home)} /></div>
                        <div className="num text-[11px] text-white/75">{budget > 0 ? <>{t('of {amount}', { amount: formatMoney(budget, home) })}{local ? ` · ${formatMoney(local.amount, local.currency)}` : ''}</> : t('No budget')}</div>
                      </div>
                      <div className="text-end">
                        <div className="text-[11px] text-white/70">{s.phase === 'upcoming' ? t('Upcoming') : t('{n} days left', { n: s.daysLeft })}</div>
                        <div className="num text-sm font-semibold">{t('avg {amount}/day', { amount: formatMoney(s.avgDaily, home) })}</div>
                      </div>
                    </div>
                    {budget > 0 && <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-black/25">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: s.status === 'over' ? STATUS_COLOR.over : '#ffffff' }}
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, (s.spent / Math.max(1, budget)) * 100)}%` }}
                        transition={{ type: 'spring', stiffness: 80, damping: 18 }}
                      />
                    </div>}
                </div>
              </CarouselCard>
            )
          })}
        </Reorder.Group>
      </div>
      {arranging ? (
        <div className="mt-0.5 flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-muted">{t('Drag to arrange')}</span>
          <motion.button
            initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.9 }}
            onClick={() => setArranging(false)}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-aurora px-3 text-[13px] font-bold text-on-accent"
          >
            <Check className="size-3.5" />{t('Done')}
          </motion.button>
        </div>
      ) : destinations.length > 1 && (
        <div className="mt-1.5 flex justify-center gap-1.5" dir="ltr">
          {ids.map((id, i) => {
            const d = byId.get(id)!
            return (
              <button
                key={id} onClick={() => center(i, true)} aria-label={d.name}
                className="h-1.5 rounded-full transition-all"
                style={{ width: i === index ? 18 : 6, background: i === index ? d.gradient[0] : 'var(--line-strong)' }}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}

/** One country card. Hold it to start arranging (and keep dragging without lifting the finger); while arranging the tiles wiggle. */
function CarouselCard({ d, focused, arranging, holding, onTap, onHold, onDrop, children }: {
  d: Destination; focused: boolean; arranging: boolean; holding: MutableRefObject<boolean>
  onTap: () => void; onHold: () => void; onDrop: () => void; children: ReactNode
}) {
  const controls = useDragControls()
  const timer = useRef<number | undefined>(undefined)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const held = useRef(false)
  const [lifted, setLifted] = useState(false)
  const cancel = () => { window.clearTimeout(timer.current); origin.current = null }
  const release = () => { cancel(); holding.current = false; setLifted(false) }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const wiggle = arranging && !lifted

  return (
    <Reorder.Item
      as="div" value={d.id} dragListener={false} dragControls={controls} onDragEnd={() => { setLifted(false); onDrop() }}
      role="button" tabIndex={0}
      onClick={() => { if (held.current || arranging) { held.current = false; return } onTap() }}
      onKeyDown={(e) => { if (!arranging && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTap() } }}
      className={`glass-card relative shrink-0 cursor-pointer select-none overflow-hidden text-start text-white [-webkit-touch-callout:none] ${arranging ? 'w-[118px] touch-none rounded-[18px] p-3' : 'w-[82%] snap-center rounded-[22px] p-4'}`}
      style={{
        background: flagBackground(d),
        boxShadow: lifted ? '0 18px 36px -12px rgba(0,0,0,0.75)' : '0 12px 28px -14px rgba(0,0,0,0.7)',
        zIndex: lifted ? 20 : 0,
      }}
      animate={{
        scale: lifted ? 1.08 : arranging || focused ? 1 : 0.92,
        opacity: arranging || focused ? 1 : 0.45,
        rotate: wiggle ? [-1.6, 1.6] : 0,
      }}
      transition={{
        rotate: wiggle ? { repeat: Infinity, repeatType: 'mirror', duration: 0.14, ease: 'easeInOut' } : { duration: 0.12 },
        scale: { type: 'spring', stiffness: 400, damping: 30 },
        opacity: { duration: 0.2 },
      }}
      onPointerDown={(e) => {
        held.current = false
        if (arranging) { holding.current = true; setLifted(true); controls.start(e); return }
        origin.current = { x: e.clientX, y: e.clientY }
        const ev = e.nativeEvent
        timer.current = window.setTimeout(() => {
          held.current = true; holding.current = true
          setLifted(true); onHold(); haptic(12)
          controls.start(ev)
        }, 450)
      }}
      onPointerMove={(e) => { if (origin.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 8) cancel() }}
      onPointerUp={release} onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </Reorder.Item>
  )
}
