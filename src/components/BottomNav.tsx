'use client'

import { animate, motion, useMotionValue, useSpring, useTransform, useVelocity } from 'framer-motion'
import { BarChart3, House, Plus, ReceiptText } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useApp, useT } from '@/lib/client/store'
import { haptic } from './ui'

const TABS = [
  { href: '/', label: 'Home', icon: House },
  // No trailing slash, and Next's default (viewport) prefetching: "/feed/" hrefs and forced full prefetches made
  // some navigations silently stall with this static export + basePath setup.
  { href: '/feed', label: 'Feed', icon: ReceiptText },
  { href: '/stats', label: 'Stats', icon: BarChart3 },
] as const

const SNAP = { type: 'spring', stiffness: 600, damping: 38, mass: 0.7 } as const
const DRAG_SLOP = 8

/**
 * Floating liquid-glass tab bar, iOS 26 style. The lens and the highlighted tab react on touch-down (no waiting for
 * the next page), dragging moves/stretches the lens under the finger and releasing snaps it and navigates at once.
 * Only the lens animates (transform/opacity); the blurred bar itself never animates, so every frame stays cheap.
 */
export function BottomNav() {
  const pathname = usePathname()
  const router = useRouter()
  const openSheet = useApp((s) => s.openSheet)
  const t = useT()
  // -1 on pages that aren't a tab (Settings/profile, Destinations, Privacy): nothing is selected there.
  const routeIndex = TABS.findIndex((tab) => (tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href)))
  // Optimistic selection: follows the finger immediately, then the route catches up.
  const [selected, setSelected] = useState(routeIndex)

  const barRef = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLSpanElement>(null)
  const tabRefs = useRef<(HTMLAnchorElement | null)[]>([])
  const [geom, setGeom] = useState<{ left: number; width: number }[]>([])
  const gesture = useRef<{ startX: number; moved: boolean; pointerId: number; index: number } | null>(null)

  const x = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 800, damping: 48, mass: 0.5 })
  const v = useVelocity(sx)
  const stretch = useTransform(v, [-2400, 0, 2400], [1.4, 1, 1.4], { clamp: true })
  const squash = useTransform(v, [-2400, 0, 2400], [0.85, 1, 0.85], { clamp: true })
  const press = useSpring(1, { stiffness: 600, damping: 30 })
  const lensScaleX = useTransform([stretch, press], ([s, p]: number[]) => s * p)
  const lensScaleY = useTransform([squash, press], ([s, p]: number[]) => s * p)

  const measure = useCallback(() => {
    setGeom(tabRefs.current.map((el) => ({ left: el?.offsetLeft ?? 0, width: el?.offsetWidth ?? 0 })))
  }, [])
  useLayoutEffect(() => {
    measure()
    // The bar can change size without a window resize (scrollbar, fonts, rotation) – keep the lens on its tab.
    const ro = new ResizeObserver(measure)
    if (barRef.current) ro.observe(barRef.current)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro.disconnect()
  }, [measure])

  // Route changed (tap, drag, back button): sync the selection.
  useEffect(() => {
    if (!gesture.current) setSelected(routeIndex)
  }, [routeIndex])

  // Keep the lens on the selected tab (also after re-measuring). Coming from "no tab", it appears in place.
  const shown = useRef(selected >= 0)
  useEffect(() => {
    const g = geom[selected]
    if (!g) { shown.current = false; return }
    if (!shown.current) { x.jump(g.left); sx.jump(g.left); shown.current = true; return }
    if (!gesture.current?.moved) animate(x, g.left, SNAP)
  }, [selected, geom, x, sx])

  const indexAt = (clientX: number) => {
    const bar = barRef.current
    if (!bar || !geom.length) return selected
    const px = clientX - bar.getBoundingClientRect().left
    let best = 0
    geom.forEach((g, i) => { if (Math.abs(g.left + g.width / 2 - px) < Math.abs(geom[best].left + geom[best].width / 2 - px)) best = i })
    return best
  }

  const setLifted = (on: boolean) => {
    press.set(on ? 1.12 : 1)
    lensRef.current?.classList.toggle('liquid-pill-pressed', on)
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (!geom.length || (e.pointerType === 'mouse' && e.button !== 0)) return
    // The touched tab lives in the gesture (not only in state): a quick tap can end before React re-renders.
    const index = indexAt(e.clientX)
    gesture.current = { startX: e.clientX, moved: false, pointerId: e.pointerId, index }
    setSelected(index)
    setLifted(true)
    haptic(4)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current
    const bar = barRef.current
    if (!g || !bar) return
    if (!g.moved) {
      if (Math.abs(e.clientX - g.startX) < DRAG_SLOP) return
      g.moved = true
      bar.setPointerCapture(g.pointerId)
    }
    const w = geom[0].width
    const min = geom[0].left
    const max = geom[geom.length - 1].left
    // Lens centred under the finger, with a little rubber-band past the ends.
    const raw = e.clientX - bar.getBoundingClientRect().left - w / 2
    const over = raw < min ? raw - min : raw > max ? raw - max : 0
    x.set(Math.min(max, Math.max(min, raw)) + over * 0.25)
    const i = indexAt(e.clientX)
    if (i !== g.index) {
      g.index = i
      setSelected(i)
      haptic(3)
    }
  }

  const finish = (e: React.PointerEvent, cancelled: boolean) => {
    const g = gesture.current
    gesture.current = null
    setLifted(false)
    if (!g) return
    if (barRef.current?.hasPointerCapture(g.pointerId)) barRef.current.releasePointerCapture(g.pointerId)
    if (cancelled) {
      setSelected(routeIndex)
      if (routeIndex >= 0) animate(x, geom[routeIndex]?.left ?? 0, SNAP)
      return
    }
    const target = g.moved ? indexAt(e.clientX) : g.index
    setSelected(target)
    animate(x, geom[target]?.left ?? 0, SNAP)
    // Taps navigate through the tab's own <Link> (its click fires right after this). A drag captured the pointer,
    // so no link gets the click – navigate here instead.
    if (g.moved && target !== routeIndex) router.push(TABS[target].href)
  }

  return (
    <nav dir="ltr" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(env(safe-area-inset-bottom),14px)]">
      <div className="pointer-events-auto mx-auto flex max-w-lg items-center gap-2.5 px-4">
        <div
          ref={barRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => finish(e, false)}
          onPointerCancel={(e) => finish(e, true)}
          className="liquid-glass flex flex-1 touch-none select-none items-center rounded-full p-1.5"
        >
          {geom.length > 0 && (
            <motion.span
              ref={lensRef}
              aria-hidden
              className="liquid-pill pointer-events-none absolute bottom-1.5 left-0 top-1.5 rounded-full"
              style={{ x: sx, width: geom[0].width, scaleX: lensScaleX, scaleY: lensScaleY }}
              initial={false}
              animate={{ opacity: selected < 0 ? 0 : 1 }}
              transition={{ duration: 0.15 }}
            />
          )}
          {TABS.map((tab, i) => {
            const active = i === selected
            const Icon = tab.icon
            return (
              <Link
                key={tab.href}
                ref={(el) => { tabRefs.current[i] = el }}
                href={tab.href}
                data-fly-target={tab.href === '/feed' ? 'feed-tab' : undefined}
                draggable={false}
                aria-current={i === routeIndex ? 'page' : undefined}
                className="relative z-10 flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 outline-none"
              >
                <Icon className={`size-[22px] transition-colors duration-150 ${active ? 'text-aurora' : 'text-ink/80'}`} strokeWidth={active ? 2.3 : 1.8} />
                <span className={`text-[10.5px] font-semibold transition-colors duration-150 ${active ? 'text-aurora' : 'text-ink/80'}`}>{t(tab.label)}</span>
              </Link>
            )
          })}
        </div>
        <motion.button
          whileTap={{ scale: 0.88 }}
          transition={{ type: 'spring', stiffness: 600, damping: 20 }}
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
