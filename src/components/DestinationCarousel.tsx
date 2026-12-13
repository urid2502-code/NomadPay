'use client'

import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { destinationBudget, STATUS_COLOR, summarize } from '@/lib/budget'
import { useApp, useT } from '@/lib/client/store'
import { currencyInfo, formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import type { Destination } from '@/lib/types'
import { Flag } from './Flag'

/** Card background built from the destination's flag colours, darkened so white text stays readable. */
export function flagBackground(d: Destination, angle = 135) {
  const [a, b] = d.gradient
  return `linear-gradient(180deg, rgba(3,23,22,0.15), rgba(3,23,22,0.55)), linear-gradient(${angle}deg, ${a} 0%, color-mix(in srgb, ${a} 55%, ${b}) 55%, ${b} 100%)`
}

/** Swipeable, snap-to-card carousel of the trip's countries (Total trip view). */
export function DestinationCarousel() {
  const { trip, destinations, expenses, setScope } = useApp()
  const t = useT()
  const home = trip.homeCurrency
  const today = todayISO()
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)

  const startIndex = Math.max(0, destinations.findIndex((d) => summarize(trip, destinations, expenses, d.id, today).phase === 'active'))

  // Open on the country you're in now.
  useEffect(() => {
    const el = track.current?.children[startIndex] as HTMLElement | undefined
    if (el && track.current) track.current.scrollLeft = el.offsetLeft - (track.current.clientWidth - el.clientWidth) / 2
    setIndex(startIndex)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinations.length])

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
      <div ref={track} onScroll={onScroll} dir="ltr" className="no-scrollbar relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-[9%] pb-2">
        {destinations.map((d, i) => {
          const s = summarize(trip, destinations, expenses, d.id, today)
          const budget = destinationBudget(d)
          const local = d.budgetInput && d.budgetInput.currency !== home ? d.budgetInput : null
          return (
            <motion.button
              key={d.id}
              onClick={() => setScope(d.id)}
              animate={{ scale: i === index ? 1 : 0.93, opacity: i === index ? 1 : 0.7 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="relative w-[82%] shrink-0 snap-center overflow-hidden rounded-[24px] border border-white/10 p-4 text-start text-white"
              style={{ background: flagBackground(d), boxShadow: i === index ? `0 16px 40px -18px ${d.gradient[0]}` : undefined }}
            >
              <span className="pointer-events-none absolute -end-12 -top-14 size-40 rounded-full blur-3xl" style={{ background: `${d.gradient[1]}66` }} />
              <div className="relative flex items-center gap-3" dir="auto">
                <span className="grid size-12 place-items-center rounded-2xl bg-white/15 backdrop-blur"><Flag d={d} size="lg" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-lg font-bold">
                    {d.name}
                    {s.phase === 'active' && <span className="rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">{t('Now')}</span>}
                    {s.phase === 'finished' && <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">{t('Done')}</span>}
                  </div>
                  <div className="num text-xs text-white/80">{formatDay(d.startDate)} – {formatDay(d.endDate)} · {currencyInfo(d.currency).symbol} {d.currency}</div>
                </div>
                <ArrowRight className="flip-rtl size-4 text-white/70" />
              </div>
              <div className="relative mt-4 flex items-end justify-between" dir="auto">
                <div>
                  <div className="text-[11px] text-white/70">{t('Spent')}</div>
                  <div className="num text-2xl font-bold leading-tight">{formatMoney(s.spent, home)}</div>
                  <div className="num text-[11px] text-white/75">{t('of {amount}', { amount: formatMoney(budget, home) })}{local ? ` · ${formatMoney(local.amount, local.currency)}` : ''}</div>
                </div>
                <div className="text-end">
                  <div className="text-[11px] text-white/70">{s.phase === 'upcoming' ? t('Upcoming') : t('{n} days left', { n: s.daysLeft })}</div>
                  <div className="num text-sm font-semibold">{t('{amount}/day', { amount: formatMoney(s.avgDaily, home) })}</div>
                </div>
              </div>
              <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-black/25">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: s.status === 'over' ? STATUS_COLOR.over : '#ffffff' }}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, (s.spent / Math.max(1, budget)) * 100)}%` }}
                  transition={{ type: 'spring', stiffness: 80, damping: 18 }}
                />
              </div>
            </motion.button>
          )
        })}
      </div>
      {destinations.length > 1 && (
        <div className="mt-1.5 flex justify-center gap-1.5" dir="ltr">
          {destinations.map((d, i) => (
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
