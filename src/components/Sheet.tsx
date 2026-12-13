'use client'

import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function Sheet({
  open, onClose, title, children, footer, tall, bare,
}: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; tall?: boolean; bare?: boolean }) {
  const drag = useDragControls()
  // Rendered into <body> so parents with overflow, filters or masks (e.g. the header) can't trap or clip the sheet.
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)
  useEffect(() => setPortalTarget(document.body), [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) onClose()
  }

  if (!portalTarget) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal>
          <motion.div
            className="absolute inset-0 bg-black/60"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            className={`relative flex w-full max-w-lg flex-col rounded-t-[28px] border border-line bg-surface shadow-2xl will-change-transform sm:rounded-[28px] ${tall ? 'h-[94dvh] sm:h-[88dvh]' : 'max-h-[92dvh]'}`}
            initial={{ y: '100%' }} animate={{ y: 0 }}
            exit={{ y: '100%', transition: { duration: 0.24, ease: [0.32, 0.72, 0, 1] } }}
            transition={{ type: 'spring', stiffness: 420, damping: 40, mass: 0.8 }}
            drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div className="flex cursor-grab touch-none justify-center pt-2.5 pb-1" onPointerDown={(e) => drag.start(e)}>
              <div className="h-1.5 w-10 rounded-full bg-line-strong" />
            </div>
            {title && (
              <div className="flex items-center justify-between px-5 pb-2 pt-1" onPointerDown={(e) => drag.start(e)}>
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
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    portalTarget,
  )
}
