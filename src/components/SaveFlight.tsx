'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { SAVED_EVENT, type SavedFx } from '@/lib/client/saveFx'
import { CategoryIcon } from './CategoryIcon'

interface Flight extends SavedFx {
  to: { x: number; y: number }
  target: HTMLElement
  kind: 'row' | 'pulse'
}

const visible = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.bottom > 60 && r.top < window.innerHeight - 90
}

/** Where the new expense "lands": its row if one is on screen (Feed, Home's recent list), else the budget ring,
 *  else the Feed tab. */
function findTarget(id: string): { el: HTMLElement; kind: Flight['kind'] } | null {
  const row = [...document.querySelectorAll<HTMLElement>(`[data-expense-id="${CSS.escape(id)}"]`)].find(visible)
  if (row) return { el: row, kind: 'row' }
  const ring = document.querySelector<HTMLElement>('[data-fly-target="ring"]')
  if (ring && visible(ring)) return { el: ring, kind: 'pulse' }
  const tab = document.querySelector<HTMLElement>('[data-fly-target="feed-tab"]')
  return tab ? { el: tab, kind: 'pulse' } : null
}

const center = (el: HTMLElement) => {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

/** After ✓: a chip with the category and amount arcs from the button to where the expense now lives, which then
 *  flashes (a row) or bounces (the budget ring / Feed tab), with a short double buzz where vibration exists. */
export function SaveFlight() {
  const [flight, setFlight] = useState<Flight | null>(null)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  useEffect(() => {
    const onSaved = (ev: Event) => {
      const fx = (ev as CustomEvent<SavedFx>).detail
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      // Let the sheet close and the new row render first.
      setTimeout(() => {
        const t = findTarget(fx.id)
        if (!t) return
        setFlight({ ...fx, to: center(t.el), target: t.el, kind: t.kind })
      }, 240)
    }
    window.addEventListener(SAVED_EVENT, onSaved)
    return () => window.removeEventListener(SAVED_EVENT, onSaved)
  }, [])

  const land = (f: Flight) => {
    setFlight(null)
    const cls = f.kind === 'row' ? 'fx-row' : 'fx-pulse'
    const els = f.kind === 'row' ? document.querySelectorAll<HTMLElement>(`[data-expense-id="${CSS.escape(f.id)}"]`) : [f.target]
    els.forEach((el) => {
      el.classList.remove(cls)
      void el.offsetWidth // restart the animation if it is still running
      el.classList.add(cls)
      setTimeout(() => el.classList.remove(cls), 1400)
    })
    if ('vibrate' in navigator) navigator.vibrate?.([8, 40, 14])
  }

  if (!mounted) return null
  return createPortal(
    <AnimatePresence>
      {flight && (
        <motion.div
          key={flight.id + flight.to.x + flight.to.y}
          className="pointer-events-none fixed left-0 top-0 z-[70] flex items-center gap-2 rounded-full bg-surface py-1.5 pe-3.5 ps-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-line"
          style={{ translateX: '-50%', translateY: '-50%' }}
          initial={{ x: flight.from.x, y: flight.from.y, scale: 0.6, opacity: 0 }}
          animate={{
            // An arc: up and over, then down into the target.
            x: [flight.from.x, (flight.from.x + flight.to.x) / 2, flight.to.x],
            y: [flight.from.y, Math.min(flight.from.y, flight.to.y) - 70, flight.to.y],
            scale: [0.6, 1.05, 0.45],
            opacity: [0, 1, 0.9],
          }}
          exit={{ opacity: 0, scale: 0.3, transition: { duration: 0.12 } }}
          transition={{ duration: 0.75, ease: [0.45, 0, 0.25, 1], times: [0, 0.45, 1] }}
          onAnimationComplete={() => land(flight)}
        >
          <CategoryIcon id={flight.category} size="sm" />
          <span className="num text-sm font-extrabold">{flight.amountText}</span>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
