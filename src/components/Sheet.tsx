'use client'

import { animate, AnimatePresence, motion, useDragControls, useMotionValue, type PanInfo } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const CLOSE_DISTANCE = 80
const CLOSE_VELOCITY = 0.45 // px per ms

/** The part of the screen above the on-screen keyboard while it is open (iOS doesn't resize the page for it). */
export function useKeyboardFrame() {
  const [frame, setFrame] = useState<{ top: number; height: number; below: number } | null>(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const open = window.innerHeight - vv.height > 120
      setFrame(open ? { top: vv.offsetTop, height: vv.height, below: Math.max(0, window.innerHeight - vv.offsetTop - vv.height) } : null)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return frame
}

/** A text field inside `root` has focus, i.e. the keyboard is (about to be) up. */
function typingIn(root: HTMLElement) {
  const el = document.activeElement as HTMLElement | null
  return !!el && root.contains(el) && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'file', 'button'].includes((el as HTMLInputElement).type)))
}

/** Nearest vertically scrollable ancestor of `el` inside `root` (null if the content doesn't scroll). */
function scrollerOf(el: HTMLElement | null, root: HTMLElement) {
  for (let n = el; n && n !== root; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n
  }
  return null
}

export function Sheet({
  open, onClose, title, children, footer, tall, bare, tint, keyboardOver,
}: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; tall?: boolean; bare?: boolean; tint?: string
  /** The keyboard slides over the sheet (nothing moves); for sheets whose buttons are at the top. */
  keyboardOver?: boolean
}) {
  const drag = useDragControls()
  const y = useMotionValue(0)
  const closeRef = useRef(onClose)
  const dialogRef = useRef<HTMLDivElement>(null)
  closeRef.current = onClose
  const keyboardFrame = useKeyboardFrame()
  const keyboard = keyboardOver ? null : keyboardFrame
  // Rendered into <body> so parents with overflow, filters or masks (e.g. the header) can't trap or clip the sheet.
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)
  useEffect(() => setPortalTarget(document.body), [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // With sheets stacked (e.g. Split over the expense sheet), only the top one closes.
      const dialogs = document.querySelectorAll('[role="dialog"]')
      if (dialogs.length && dialogs[dialogs.length - 1] !== dialogRef.current) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  // Swipe down anywhere on the sheet (when its content is scrolled to the top) to dismiss, like iOS sheets.
  // Native touch listeners (non-passive) so the gesture wins over iOS rubber-band scrolling.
  const [sheetEl, setSheetEl] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    const root = sheetEl
    if (!root) return
    let start: { x: number; y: number; scroller: HTMLElement | null } | null = null
    let state: 'idle' | 'dragging' | 'ignore' = 'idle'
    let last = { y: 0, t: 0 }
    let velocity = 0
    let typing = false
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement
      if (e.touches.length !== 1 || target.closest('input[type="range"], textarea, .leaflet-container, [data-no-sheet-drag]')) {
        state = 'ignore'
        return
      }
      const t = e.touches[0]
      start = { x: t.clientX, y: t.clientY, scroller: scrollerOf(target, root) }
      typing = typingIn(root)
      state = 'idle'
      last = { y: t.clientY, t: e.timeStamp }
      velocity = 0
    }
    const onMove = (e: TouchEvent) => {
      if (!start || state === 'ignore') return
      const t = e.touches[0]
      const dx = t.clientX - start.x
      const dy = t.clientY - start.y
      if (state === 'idle') {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
        const atTop = !start.scroller || start.scroller.scrollTop <= 0
        state = dy > 0 && Math.abs(dy) > Math.abs(dx) && atTop ? 'dragging' : 'ignore'
        if (state !== 'dragging') return
      }
      e.preventDefault()
      const dt = Math.max(1, e.timeStamp - last.t)
      velocity = (t.clientY - last.y) / dt
      last = { y: t.clientY, t: e.timeStamp }
      y.set(Math.max(0, dy))
    }
    const onEnd = () => {
      if (state === 'dragging') {
        const swipedAway = y.get() > CLOSE_DISTANCE || velocity > CLOSE_VELOCITY
        // While typing, a swipe down only puts the keyboard away, so nothing typed is lost.
        if (swipedAway && typing) (document.activeElement as HTMLElement | null)?.blur()
        if (swipedAway && !typing) closeRef.current()
        else animate(y, 0, { type: 'spring', stiffness: 500, damping: 40 })
      }
      start = null
      state = 'idle'
    }
    root.addEventListener('touchstart', onStart, { passive: true })
    root.addEventListener('touchmove', onMove, { passive: false })
    root.addEventListener('touchend', onEnd)
    root.addEventListener('touchcancel', onEnd)
    return () => {
      root.removeEventListener('touchstart', onStart)
      root.removeEventListener('touchmove', onMove)
      root.removeEventListener('touchend', onEnd)
      root.removeEventListener('touchcancel', onEnd)
    }
  }, [sheetEl, y])

  // Mouse: drag the handle / title bar.
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > CLOSE_DISTANCE || info.velocity.y > 450) onClose()
  }
  const startMouseDrag = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') drag.start(e)
  }

  if (!portalTarget) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          ref={dialogRef} className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal
          // Keyboard open: sit right above it, so the sheet's buttons (Save, Done) stay reachable.
          style={keyboard ? { top: keyboard.top, height: keyboard.height, bottom: 'auto' } : undefined}
          data-keyboard={keyboard ? '' : undefined}
        >
          <motion.div
            className="absolute inset-0 bg-black/60"
            // The iOS keyboard is see-through: keep the page behind it dimmed too.
            style={keyboard ? { bottom: -keyboard.below - 80 } : undefined}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            ref={setSheetEl}
            className={`relative flex w-full max-w-lg flex-col rounded-t-[28px] border border-line bg-surface shadow-2xl will-change-transform sm:rounded-[28px] ${tall ? 'h-[94dvh] sm:h-[88dvh]' : 'max-h-[92dvh]'}`}
            style={{ y, ...(keyboard ? (tall ? { height: `calc(${keyboard.height}px - env(safe-area-inset-top) - 8px)` } : { maxHeight: `calc(${keyboard.height}px - env(safe-area-inset-top) - 8px)` }) : null) }}
            initial={{ y: '100%' }} animate={{ y: 0 }}
            exit={{ y: '100%', transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] } }}
            transition={{ type: 'spring', stiffness: 420, damping: 40, mass: 0.8 }}
            drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 1 }}
            onDragEnd={onDragEnd}
          >
            <div className="flex cursor-grab touch-none justify-center rounded-t-[27px] pb-2 pt-3 transition-colors duration-300" style={tint ? { background: tint } : undefined} onPointerDown={startMouseDrag}>
              <div className="h-1.5 w-10 rounded-full bg-line-strong" />
            </div>
            {title && (
              <div className="flex items-center justify-between px-5 pb-2 pt-1" onPointerDown={startMouseDrag}>
                <h2 className="text-lg font-bold tracking-tight">{title}</h2>
                <button onClick={onClose} className="grid size-9 place-items-center rounded-full bg-surface-2 text-muted hover:text-ink" aria-label="Close">
                  <X className="size-4" />
                </button>
              </div>
            )}
            {bare ? (
              <div className="flex min-h-0 flex-1 flex-col">{children}</div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
            )}
            {footer && <div className="safe-bottom border-t border-line px-5 pt-3">{footer}</div>}
            {/* Behind the see-through keyboard: more sheet, not the page. */}
            {keyboard && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-full bg-surface" style={{ height: keyboard.below + 80 }} />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    portalTarget,
  )
}
