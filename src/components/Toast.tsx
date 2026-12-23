'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { useApp } from '@/lib/client/store'

export function ToastHost() {
  const toast = useApp((s) => s.toast)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] flex justify-center px-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ y: -40, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            // Leaves quickly: a slow fade over the header reads as a smudge.
            exit={{ y: -16, opacity: 0, scale: 0.97, transition: { duration: 0.14, ease: 'easeIn' } }}
            transition={{ type: 'spring', stiffness: 500, damping: 34 }}
            className="pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl border border-line-strong bg-surface-2 px-4 py-3 text-sm font-semibold shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]"
            role="status"
          >
            {toast.tone === 'success' ? <CheckCircle2 className="size-4 shrink-0 text-aurora" /> : toast.tone === 'error' ? <XCircle className="size-4 shrink-0 text-coral" /> : <Info className="size-4 shrink-0 text-steel" />}
            <span className="num" dir="auto">{toast.message}</span>
            {toast.action && (
              <button
                onClick={() => { toast.action!.run(); useApp.setState({ toast: null }) }}
                className="ms-2 rounded-lg bg-aurora/15 px-2.5 py-1 text-xs font-bold text-aurora"
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
