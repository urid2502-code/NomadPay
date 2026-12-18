'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Centered "are you sure?" pop-up that sits above sheets. Escape or a tap outside cancels. */
export function ConfirmDialog({
  open, title, message, confirmLabel, cancelLabel, icon, onConfirm, onCancel, tone = 'danger',
}: {
  open: boolean; title: ReactNode; message?: ReactNode; confirmLabel: string; cancelLabel: string; icon?: ReactNode
  onConfirm: () => void; onCancel: () => void
  /** danger = red (delete); accent = the theme colour (a positive confirmation). */
  tone?: 'danger' | 'accent'
}) {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  useEffect(() => setTarget(document.body), [])
  useEffect(() => {
    if (!open) return
    // Capture phase + stop, so Escape closes only this pop-up and not the sheet underneath.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onCancel() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onCancel])
  if (!target) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[55] grid place-items-center px-8" role="alertdialog" aria-modal data-no-sheet-drag>
          <motion.div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onCancel} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
          <motion.div
            className="relative w-full max-w-[300px] rounded-[26px] border border-line bg-surface p-5 text-center shadow-2xl"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 520, damping: 34 }}
          >
            {icon && <div className={`mx-auto mb-3 grid size-12 place-items-center rounded-full ${tone === 'accent' ? 'bg-aurora/15 text-aurora' : 'bg-coral/12 text-coral'}`}>{icon}</div>}
            <div className="font-display text-[17px] font-extrabold leading-snug" dir="auto">{title}</div>
            {message && <div className="mt-1.5 text-[13px] leading-snug text-muted" dir="auto">{message}</div>}
            <div className="mt-5 flex gap-2">
              <button onClick={onCancel} className="flex-1 rounded-2xl bg-surface-2 py-3 text-sm font-bold active:bg-surface-3">{cancelLabel}</button>
              <button onClick={onConfirm} className={`flex-1 rounded-2xl py-3 text-sm font-extrabold active:opacity-85 ${tone === 'accent' ? 'bg-aurora text-on-accent' : 'bg-coral text-white'}`}>{confirmLabel}</button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    target,
  )
}
