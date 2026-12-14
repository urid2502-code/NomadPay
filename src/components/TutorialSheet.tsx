'use client'

import { PlayCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BASE_PATH } from '@/lib/config'
import { useAppState, useT } from '@/lib/client/store'
import { Sheet } from './Sheet'

const SEEN_KEY = 'np-tour-seen'
const OPEN_EVENT = 'np:open-tutorial'

/** Open the "How to use NomadPay" video from anywhere (e.g. Settings). */
export function openTutorial() {
  window.dispatchEvent(new Event(OPEN_EVENT))
}

/** Short walkthrough video: shown once on a user's first visit, and on demand from the profile. */
export function TutorialSheet() {
  const { ready, pendingJoin } = useAppState('ready', 'pendingJoin')
  const t = useT()
  const [open, setOpen] = useState(false)
  const video = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_EVENT, show)
    return () => window.removeEventListener(OPEN_EVENT, show)
  }, [])

  // First visit: wait until the app has loaded, and don't compete with an invite link.
  useEffect(() => {
    if (!ready || pendingJoin) return
    try {
      if (localStorage.getItem(SEEN_KEY)) return
    } catch { return }
    const id = setTimeout(() => setOpen(true), 600)
    return () => clearTimeout(id)
  }, [ready, pendingJoin])

  const close = () => {
    video.current?.pause()
    try { localStorage.setItem(SEEN_KEY, '1') } catch { /* private mode */ }
    setOpen(false)
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={<span className="flex items-center gap-2"><PlayCircle className="size-5 text-aurora" />{t('How to use NomadPay')}</span>}
      footer={<button onClick={close} className="w-full rounded-2xl bg-aurora py-3.5 font-bold text-[#04110f]">{t('Got it, let’s go')}</button>}
    >
      <p className="mb-3 text-sm text-muted">{t('A short tour: installing the app, signing in, budgets, expenses, receipts, splitting with friends and importing. You can watch it again any time from your profile.')}</p>
      <video
        ref={video}
        src={`${BASE_PATH}/tutorial/nomadpay-tour.mp4`}
        poster={`${BASE_PATH}/tutorial/poster.jpg`}
        controls
        playsInline
        preload="metadata"
        className="mx-auto block max-h-[58dvh] w-auto rounded-2xl border border-line bg-black"
      />
    </Sheet>
  )
}
