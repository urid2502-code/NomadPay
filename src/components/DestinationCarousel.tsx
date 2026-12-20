'use client'

import { RollingText } from './RollingText'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { destinationBudget, STATUS_COLOR, summarize } from '@/lib/budget'
import { useAppState, useT } from '@/lib/client/store'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import { orderedLegs } from '@/lib/legOrder'
import type { Destination } from '@/lib/types'
import { Flag } from './Flag'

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

/** Swipeable, snap-to-card carousel of the trip's countries (Total trip view). */
export function DestinationCarousel() {
  const { trip, destinations, expenses, setScope } = useAppState('trip', 'destinations', 'expenses', 'setScope')
  const legs = orderedLegs(destinations, 'oldest')
  const t = useT()
  const home = trip.homeCurrency
  const today = todayISO()
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)

  const startIndex = Math.max(0, legs.findIndex((d) => summarize(trip, destinations, expenses, d.id, today).phase === 'active'))

  // Open on the country you're in now.
  useEffect(() => {
    const el = track.current?.children[startIndex] as HTMLElement | undefined
    if (el && track.current) track.current.scrollLeft = el.offsetLeft - (track.current.clientWidth - el.clientWidth) / 2
    setIndex(startIndex)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legs.map((d) => d.id).join()])

  const onScroll = () => {
    const el = track.current
    if (!el) return
    const center = el.scrollLeft + el.clientWidth / 2
    let best = 0
    let bestDist = Infinity
    ;[...el.children].forEach((c, i) => {
      const card = c as HTMLElement
      const dist = Math.abs(card.offsetLeft + card.clientWidth / 2 - center)
      if (dist < bestDist) { bestDist = dist; best = i }
    })
    setIndex(best)
  }

  const goTo = (i: number) => {
    const el = track.current?.children[i] as HTMLElement | undefined
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }

  if (!destinations.length) return null

  return (
    <div>
      <div
        ref={track} onScroll={onScroll} dir="ltr"
        className="no-scrollbar relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-[9%] pb-3 pt-1"
        style={{ maskImage: 'linear-gradient(90deg, transparent 0, #000 12%, #000 88%, transparent 100%)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 12%, #000 88%, transparent 100%)' }}
      >
        {legs.map((d, i) => {
          const s = summarize(trip, destinations, expenses, d.id, today)
          const budget = destinationBudget(d)
          const local = d.budgetInput && d.budgetInput.currency !== home ? d.budgetInput : null
          return (
            <motion.button
              key={d.id}
              onClick={() => setScope(d.id)}
              animate={{ scale: i === index ? 1 : 0.92, opacity: i === index ? 1 : 0.45 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="glass-card relative w-[82%] shrink-0 snap-center overflow-hidden rounded-[22px] p-4 text-start text-white"
              style={{
                background: flagBackground(d),
                boxShadow: '0 12px 28px -14px rgba(0,0,0,0.7)',
              }}
            >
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
                  <div className="num text-sm font-semibold">{t('{amount}/day', { amount: formatMoney(s.avgDaily, home) })}</div>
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
            </motion.button>
          )
        })}
      </div>
      {destinations.length > 1 && (
        <div className="mt-1.5 flex justify-center gap-1.5" dir="ltr">
          {legs.map((d, i) => (
            <button
              key={d.id} onClick={() => goTo(i)} aria-label={d.name}
              className="h-1.5 rounded-full transition-all"
              style={{ width: i === index ? 18 : 6, background: i === index ? d.gradient[0] : 'var(--line-strong)' }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
