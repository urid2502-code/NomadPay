'use client'

import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill'
import { useEffect, type ReactNode } from 'react'
import { applyTheme, useApp } from '@/lib/client/store'
import { asset } from '@/lib/config'
import { BottomNav } from './BottomNav'
import { ExpenseSheet } from './ExpenseSheet'
import { JoinSheet } from './JoinSheet'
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
    // Poll for webhook (Apple Pay) expenses while the app is open.
    const poll = setInterval(() => { if (document.visibilityState === 'visible') void syncNow() }, 15000)

    const onMessage = (e: MessageEvent) => { if (e.data?.type === 'flush-outbox') void syncNow() }
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register(asset('/sw.js'), { scope: asset('/') }).catch(() => undefined)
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

  return (
    <>
      <main className="mx-auto min-h-dvh max-w-lg pb-32">{children}</main>
      <BottomNav />
      <ExpenseSheet />
      <JoinSheet />
      <ToastHost />
    </>
  )
}
