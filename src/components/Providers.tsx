'use client'

import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill'
import { useEffect, type ReactNode } from 'react'
import { applyTheme, useApp } from '@/lib/client/store'
import { asset } from '@/lib/config'
import { BottomNav } from './BottomNav'
import { SaveFlight } from './SaveFlight'
import { Footer } from './Footer'
import { ExpenseSheet } from './ExpenseSheet'
import { JoinSheet } from './JoinSheet'
import { TutorialSheet } from './TutorialSheet'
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
    // When a new deploy's service worker takes over, reload once so the installed app never shows a stale version.
    const hadController = 'serviceWorker' in navigator && !!navigator.serviceWorker.controller
    let reloaded = false
    const onControllerChange = () => {
      if (!hadController || reloaded) return
      reloaded = true
      window.location.reload()
    }
    const checkForUpdate = () => {
      if (document.visibilityState === 'visible') void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => undefined)
    }
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register(asset('/sw.js'), { scope: asset('/') }).catch(() => undefined)
      navigator.serviceWorker.addEventListener('message', onMessage)
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
      document.addEventListener('visibilitychange', checkForUpdate)
    }
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      document.removeEventListener('visibilitychange', visible)
      document.removeEventListener('visibilitychange', checkForUpdate)
      clearInterval(poll)
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onMessage)
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      }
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
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col pb-32">
        <div>{children}</div>
        <Footer />
      </main>
      <BottomNav />
      <SaveFlight />
      <ExpenseSheet />
      <JoinSheet />
      <TutorialSheet />
      <ToastHost />
    </>
  )
}
