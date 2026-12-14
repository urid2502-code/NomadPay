'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Camera, ImagePlus, Loader2, Receipt, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAppState, useT } from '@/lib/client/store'

/**
 * Receipt photo for an expense: snap one with the camera or pick one from the library. Stored on the expense as a
 * compressed JPEG data URL (about 100 KB), so it works offline and syncs with the rest of the trip.
 */
export function ReceiptField({ value, onChange }: { value?: string; onChange: (v: string | undefined) => void }) {
  const { showToast } = useAppState('showToast')
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState(false)

  async function pick(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      const { compressImage } = await import('@/lib/client/image')
      onChange(await compressImage(file, 1400, 0.72))
    } catch {
      showToast(t('Could not read that photo'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const input = (capture: boolean) => (
    <input
      type="file" accept="image/*" className="hidden" {...(capture ? { capture: 'environment' as const } : {})}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f) }}
    />
  )

  if (busy) {
    return (
      <div className="mt-3 flex h-14 items-center justify-center gap-2 rounded-2xl bg-surface-2 text-sm font-semibold text-muted">
        <Loader2 className="size-4 animate-spin" />{t('Adding receipt…')}
      </div>
    )
  }

  if (!value) {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-2xl bg-surface-2 p-1.5">
        <span className="flex items-center gap-1.5 ps-2 text-xs font-semibold text-muted"><Receipt className="size-4" />{t('Receipt')}</span>
        <label className="ms-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-surface px-3 py-2 text-[13px] font-semibold active:bg-surface-3">
          <Camera className="size-4 text-aurora" />{t('Take photo')}{input(true)}
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-surface px-3 py-2 text-[13px] font-semibold active:bg-surface-3">
          <ImagePlus className="size-4 text-aurora" />{t('Choose')}{input(false)}
        </label>
      </div>
    )
  }

  return (
    <>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-surface-2 p-1.5">
        <button onClick={() => setViewing(true)} className="shrink-0 overflow-hidden rounded-xl" aria-label={t('View receipt')}>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          <img src={value} alt="" className="size-14 object-cover" />
        </button>
        <button onClick={() => setViewing(true)} className="min-w-0 flex-1 text-start">
          <div className="text-sm font-semibold">{t('Receipt attached')}</div>
          <div className="text-xs text-muted">{t('Tap to view')}</div>
        </button>
        <label className="grid size-9 cursor-pointer place-items-center rounded-full bg-surface text-muted active:bg-surface-3" aria-label={t('Replace receipt')}>
          <Camera className="size-4" />{input(true)}
        </label>
        <button onClick={() => onChange(undefined)} className="grid size-9 place-items-center rounded-full bg-coral/10 text-coral" aria-label={t('Remove receipt')}>
          <Trash2 className="size-4" />
        </button>
      </div>
      <ReceiptViewer src={viewing ? value : null} onClose={() => setViewing(false)} />
    </>
  )
}

/** Full-screen receipt photo above everything; tap or Escape closes it. */
export function ReceiptViewer({ src, onClose }: { src: string | null; onClose: () => void }) {
  const t = useT()
  const [target, setTarget] = useState<HTMLElement | null>(null)
  useEffect(() => setTarget(document.body), [])
  useEffect(() => {
    if (!src) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [src, onClose])
  if (!target) return null
  return createPortal(
    <AnimatePresence>
      {src && (
        <motion.div
          className="fixed inset-0 z-[58] flex items-center justify-center bg-black/90 p-4 pt-[max(env(safe-area-inset-top),1rem)]"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} data-no-sheet-drag role="dialog" aria-modal aria-label={t('Receipt')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          <motion.img src={src} alt={t('Receipt')} className="max-h-full max-w-full rounded-xl object-contain" initial={{ scale: 0.96 }} animate={{ scale: 1 }} />
          <button onClick={onClose} className="absolute end-4 top-[max(env(safe-area-inset-top),1rem)] grid size-10 place-items-center rounded-full bg-white/15 text-white" aria-label={t('Close')}>
            <X className="size-5" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>,
    target,
  )
}
