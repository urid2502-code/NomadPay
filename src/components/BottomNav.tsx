'use client'

import { motion, useMotionValue, useSpring, useTransform, useVelocity, animate } from 'framer-motion'
import { BarChart3, House, Plus, ReceiptText } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useApp, useT } from '@/lib/client/store'
import { haptic } from './ui'

const TABS = [
  { href: '/', label: 'Home', icon: House },
  { href: '/feed', label: 'Feed', icon: ReceiptText },
  { href: '/stats', label: 'Stats', icon: BarChart3 },
] as const

const SNAP = { type: 'spring', stiffness: 520, damping: 34, mass: 0.9 } as const

/**
 * Floating liquid-glass tab bar. Like iOS 26 it is "physical": pressing grows the bar and lifts the lens,
 * dragging moves the lens under the finger and stretches it with speed, releasing snaps it to the nearest tab
 * with a spring and opens that tab. Only transforms are animated, so it stays smooth on iPhone.
 */
export function BottomNav() {
  const pathname = usePathname()
  const router = useRouter()
  const openSheet = useApp((s) => s.openSheet)
  const t = useT()
  const activeIndex = Math.max(0, TABS.findIndex((tab) => (tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href))))

  const barRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<(HTMLAnchorElement | null)[]>([])
  const [geom, setGeom] = useState<{ left: number; width: number }[]>([])
  const [pressed, setPressed] = useState(false)
  const drag = useRef<{ startX: number; moved: boolean; pointerId: number } | null>(null)

  // Lens position (px) with a spring on top so jumps and snaps feel fluid; velocity drives the stretch.
  const x = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 700, damping: 45, mass: 0.6 })
  const v = useVelocity(sx)
  const stretch = useTransform(v, [-2400, 0, 2400], [1.45, 1, 1.45], { clamp: true })
  const squash = useTransform(v, [-2400, 0, 2400], [0.82, 1, 0.82], { clamp: true })
  const press = useSpring(1, { stiffness: 500, damping: 26 })
  const lensScaleX = useTransform([stretch, press], ([s, p]: number[]) => s * p)
  const lensScaleY = useTransform([squash, press], ([s, p]: number[]) => s * p)
  const justDragged = useRef(false)

  const measure = useCallback(() => {
    setGeom(tabRefs.current.map((el) => ({ left: el?.offsetLeft ?? 0, width: el?.offsetWidth ?? 0 })))
  }, [])
  useLayoutEffect(() => {
    measure()
    // Re-measure whenever the bar itself changes size (scrollbar appearing, fonts loading, rotation), not only on
    // window resize – otherwise the lens drifts off its tab.
    const ro = new ResizeObserver(measure)
    if (barRef.current) ro.observe(barRef.current)
    tabRefs.current.forEach((el) => el && ro.observe(el))
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro.disconnect()
  }, [measure])

  // Follow route changes (taps, back button) when not dragging.
  useEffect(() => {
    const g = geom[activeIndex]
    if (g && !drag.current) animate(x, g.left, SNAP)
  }, [activeIndex, geom, x])

  const nearest = (centerX: number) => {
    let best = 0
    geom.forEach((g, i) => { if (Math.abs(g.left + g.width / 2 - centerX) < Math.abs(geom[best].left + geom[best].width / 2 - centerX)) best = i })
    return best
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (!geom.length) return
    drag.current = { startX: e.clientX, moved: false, pointerId: e.pointerId }
    justDragged.current = false
    setPressed(true)
    press.set(1.14)
    haptic(4)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const bar = barRef.current
    if (!d || !bar) return
    if (!d.moved && Math.abs(e.clientX - d.startX) < 6) return
    if (!d.moved) {
      d.moved = true
      bar.setPointerCapture(d.pointerId)
    }
    const rect = bar.getBoundingClientRect()
    const zoom = rect.width / (bar.offsetWidth || rect.width)
    const w = geom[0].width
    const min = geom.reduce((m, g) => Math.min(m, g.left), Infinity)
    const max = geom.reduce((m, g) => Math.max(m, g.left), -Infinity)
    // Lens centred under the finger, with a little rubber-band past the ends.
    const raw = (e.clientX - rect.left) / zoom - w / 2
    const over = raw < min ? raw - min : raw > max ? raw - max : 0
    x.set(Math.min(max, Math.max(min, raw)) + over * 0.25)
  }
  const finish = (e: React.PointerEvent, cancelled = false) => {
    const d = drag.current
    drag.current = null
    setPressed(false)
    press.set(1)
    if (!d) return
    if (barRef.current?.hasPointerCapture(d.pointerId)) barRef.current.releasePointerCapture(d.pointerId)
    justDragged.current = d.moved
    if (!d.moved || cancelled) {
      if (cancelled) animate(x, geom[activeIndex]?.left ?? 0, SNAP)
      return // plain tap: the tab's own link handles navigation
    }
    const target = nearest(x.get() + geom[0].width / 2)
    animate(x, geom[target].left, SNAP)
    haptic(10)
    if (target !== activeIndex) router.push(TABS[target].href)
  }

  return (
    <nav dir="ltr" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(env(safe-area-inset-bottom),14px)]">
      <div className="pointer-events-auto mx-auto flex max-w-lg items-center gap-2.5 px-4">
        <motion.div
          ref={barRef}
          animate={{ scale: pressed ? 1.04 : 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 22 }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => finish(e)}
          onPointerCancel={(e) => finish(e, true)}
          className="liquid-glass flex flex-1 touch-none select-none items-center rounded-full p-1.5"
        >
          {geom.length > 0 && (
            <motion.span
              aria-hidden
              className={`liquid-pill pointer-events-none absolute bottom-1.5 left-0 top-1.5 rounded-full ${pressed ? 'liquid-pill-pressed' : ''}`}
              style={{ x: sx, width: geom[0].width, scaleX: lensScaleX, scaleY: lensScaleY }}
            />
          )}
          {TABS.map((tab, i) => {
            const active = i === activeIndex
            const Icon = tab.icon
            return (
              <Link
                key={tab.href}
                ref={(el) => { tabRefs.current[i] = el }}
                href={tab.href}
                draggable={false}
                onClick={(e) => {
                  if (justDragged.current) { e.preventDefault(); justDragged.current = false; return }
                  haptic(4)
                }}
                className="relative z-10 flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5"
              >
                <Icon className={`size-[22px] transition-colors ${active ? 'text-aurora' : 'text-ink/80'}`} strokeWidth={active ? 2.3 : 1.8} />
                <span className={`text-[10.5px] font-semibold transition-colors ${active ? 'text-aurora' : 'text-ink/80'}`}>{t(tab.label)}</span>
              </Link>
            )
          })}
        </motion.div>
        <motion.button
          whileTap={{ scale: 0.86 }}
          transition={{ type: 'spring', stiffness: 500, damping: 18 }}
          onClick={() => { haptic(12); openSheet() }}
          className="fab-glow grid size-[62px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-neon to-aurora text-on-accent"
          aria-label={t('Add expense')}
        >
          <Plus className="size-7" strokeWidth={2.8} />
        </motion.button>
      </div>
    </nav>
  )
}
