'use client'

import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill'
import { useEffect, type ReactNode } from 'react'
import { applyTheme, useApp } from '@/lib/client/store'
import { BottomNav } from './BottomNav'
import { ExpenseSheet } from './ExpenseSheet'
import { ToastHost } from './Toast'

type SyncCapableRegistration = ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }

function requestBackgroundSync() {
  if (!('serviceWorker' in navigator)) return
  void navigator.serviceWorker.getRegistration().then((reg) => (reg as SyncCapableRegistration | undefined)?.sync?.register('nomadpay-outbox')).catch(() => undefined)
}

export function Providers({ children }: { children: ReactNode }) {
  const init = useApp((s) => s.init)
  const setOnline = useApp((s) => s.setOnline)
  const syncNow = useApp((s) => s.syncNow)
  const token = useApp((s) => s.sync.token)
  const online = useApp((s) => s.online)
  const theme = useApp((s) => s.theme)

  useEffect(() => {
    void init()
    // Windows has no flag emoji glyphs; loads a tiny flags-only webfont there.
    polyfillCountryFlagEmojis()
    const on = () => setOnline(true)
    const off = () => { setOnline(false); requestBackgroundSync() }
    const visible = () => { if (document.visibilityState === 'visible') void syncNow() }
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    document.addEventListener('visibilitychange', visible)
    // Fallback polling for webhook (Apple Pay) expenses while the app is open.
    const poll = setInterval(() => { if (document.visibilityState === 'visible') void syncNow() }, 20000)

    const onMessage = (e: MessageEvent) => { if (e.data?.type === 'flush-outbox') void syncNow() }
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined)
      navigator.serviceWorker.addEventListener('message', onMessage)
    }
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      document.removeEventListener('visibilitychange', visible)
      clearInterval(poll)
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('message', onMessage)
    }
  }, [init, setOnline, syncNow])

  // Follow the phone's light/dark setting live while the preference is 'system'.
  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme])

  // Real-time push of server-side changes (Apple Pay webhook) via Server-Sent Events.
  useEffect(() => {
    if (!token || !online || typeof EventSource === 'undefined') return
    const es = new EventSource(`/api/stream?token=${encodeURIComponent(token)}`)
    es.addEventListener('change', () => void syncNow())
    return () => es.close()
  }, [token, online, syncNow])

  return (
    <>
      <main className="mx-auto min-h-dvh max-w-lg pb-32">{children}</main>
      <BottomNav />
      <ExpenseSheet />
      <ToastHost />
    </>
  )
}
