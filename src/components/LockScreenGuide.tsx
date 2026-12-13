'use client'

import { AlertTriangle, Flashlight, Lock } from 'lucide-react'
import Link from 'next/link'
import { useApp, useT } from '@/lib/client/store'
import { API_BASE } from '@/lib/config'
import { LogoMark } from './Logo'
import { Sheet } from './Sheet'
import { CopyField } from './ShortcutGuide'

const MENU = ['Food & Drink', 'Transport', 'Coffee', 'Accommodation', 'Activities & Treks', 'Shopping & Gear', 'Misc']
const PAYMENTS = ['Cash', 'Credit/Debit', 'Apple Pay', 'Travel Card']

const FIELDS: [string, string][] = [
  ['amount', 'Provided Input'],
  ['category', 'Chosen Item (category menu)'],
  ['payment_method', 'Chosen Item (payment menu) or text “Cash”'],
  ['timestamp', 'Current Date › ISO 8601'],
  ['merchant', 'optional, e.g. Ask for Text'],
]

/** Illustration: iPhone lock screen with the NomadPay shortcut in place of the flashlight, plus the prompts it shows. */
function LockScreenMock() {
  return (
    <div className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2" dir="ltr">
      <div className="w-[176px] shrink-0 snap-center rounded-[28px] border border-white/10 bg-black p-1.5">
        <div className="relative h-[320px] overflow-hidden rounded-[22px] bg-gradient-to-b from-[#0A7075] via-[#032F30] to-[#031716] text-white">
          <div className="pt-6 text-center text-[11px] font-semibold text-white/80">Sunday 13 December</div>
          <div className="num text-center text-[52px] font-bold leading-none tracking-tight">9:41</div>
          <div className="absolute inset-x-5 bottom-5 flex items-center justify-between">
            <span className="grid size-10 place-items-center rounded-full bg-white/15 ring-2 ring-aurora backdrop-blur"><LogoMark className="size-6" /></span>
            <span className="grid size-10 place-items-center rounded-full bg-white/15 backdrop-blur"><Flashlight className="size-4" /></span>
          </div>
        </div>
      </div>
      <div className="w-[176px] shrink-0 snap-center rounded-[28px] border border-white/10 bg-black p-1.5">
        <div className="relative h-[320px] overflow-hidden rounded-[22px] bg-[#1C1C1E] p-3 text-[11px] text-white">
          <div className="mt-8 rounded-2xl bg-[#2C2C2E] p-3">
            <div className="text-center font-semibold">Amount</div>
            <div className="num mt-2 rounded-lg bg-black/40 px-2 py-1.5 text-end text-base">185</div>
          </div>
          <div className="mt-3 overflow-hidden rounded-2xl bg-[#2C2C2E]">
            {MENU.slice(0, 5).map((m, i) => (
              <div key={m} className={`border-b border-white/5 px-3 py-1.5 last:border-0 ${i === 0 ? 'text-[#64B5FF]' : ''}`}>{m}</div>
            ))}
          </div>
        </div>
      </div>
      <div className="w-[176px] shrink-0 snap-center rounded-[28px] border border-white/10 bg-black p-1.5">
        <div className="relative h-[320px] overflow-hidden rounded-[22px] bg-gradient-to-b from-[#0A7075] via-[#032F30] to-[#031716] p-2.5 text-white">
          <div className="mt-24 rounded-2xl bg-white/15 p-2.5 text-[10px] backdrop-blur">
            <div className="text-white/60">SHORTCUTS · now</div>
            <div className="mt-0.5 font-semibold">NomadPay</div>
            <div className="text-white/85">Logged 185 THB → ₪18 · Food &amp; Drink · Thailand</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function LockScreenGuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sync } = useApp()
  const t = useT()
  const url = `${API_BASE}/apple-pay`
  const token = sync.hookToken

  const steps: { title: string; body: string; extra?: 'menu' | 'payments' | 'fields' }[] = [
    { title: t('Create the shortcut'), body: t('Shortcuts → + → name it “NomadPay”. Add “Ask for Input”, type Number, prompt “Amount”.') },
    { title: t('Add a category menu'), body: t('Add “Choose from List” with a List of the categories you use most. Use these exact names:'), extra: 'menu' },
    { title: t('Optional: payment method'), body: t('Add a second “Choose from List” with how you paid. Skip it to always log Cash.'), extra: 'payments' },
    { title: t('Send it to NomadPay'), body: t('Add “Get Contents of URL” with the URL below, Method POST, header Authorization = Bearer YOUR_TOKEN, and a JSON body:'), extra: 'fields' },
    { title: t('Show a confirmation'), body: t('Add “Get Dictionary Value” (key: message) → “Show Notification”.') },
    { title: t('Put it on the Lock Screen'), body: t('Long-press the Lock Screen → Customize → Lock Screen. Tap − on the flashlight or camera button, then + → Shortcut → NomadPay. (iOS 18 or later)') },
  ]

  return (
    <Sheet open={open} onClose={onClose} tall title={<span className="flex items-center gap-2"><Lock className="size-5 text-aurora" />{t('Lock Screen quick add')}</span>}>
      <div className="relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#032F30] to-[#0A7075] p-4 text-white">
        <div className="font-bold">{t('Log an expense without opening the app')}</div>
        <div className="mt-0.5 text-xs text-white/70">{t('Tap the NomadPay button on your Lock Screen, type the amount, pick a category – done. Destination, currency and exchange rate are filled in automatically.')}</div>
      </div>

      {!token && (
        <div className="mb-4 flex gap-2 rounded-2xl border border-amber/40 bg-amber/10 p-3 text-sm">
          <AlertTriangle className="size-4 shrink-0 text-amber" />
          <span>{t('Sign in with Google to get your personal key:')} <Link className="font-semibold underline" href="/settings">{t('Settings → Account')}</Link></span>
        </div>
      )}

      <LockScreenMock />

      <div className="mt-4 space-y-3">
        <CopyField label={t('Webhook URL')} value={url} />
        {token && <CopyField label={t('Personal key')} value={token} secret />}
      </div>

      <ol className="mt-5 space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-aurora/15 text-sm font-bold text-aurora">{i + 1}</span>
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold">{s.title}</div>
              <div className="mt-0.5 text-muted">{s.body}</div>
              {(s.extra === 'menu' || s.extra === 'payments') && (
                <div className="mt-2 flex flex-wrap gap-1.5" dir="ltr">
                  {(s.extra === 'menu' ? MENU : PAYMENTS).map((m) => <code key={m} className="rounded-lg bg-surface-2 px-2 py-1 text-xs font-semibold">{m}</code>)}
                </div>
              )}
              {s.extra === 'fields' && (
                <div className="mt-2 overflow-hidden rounded-xl border border-line" dir="ltr">
                  {FIELDS.map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-xs last:border-0">
                      <code className="font-semibold text-aurora">{k}</code>
                      <span className="text-end text-muted">{v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-4 rounded-2xl bg-surface-2 p-3 text-xs text-muted">
        {t('The same shortcut also works from Control Center, the Action Button, or Back Tap (Settings → Accessibility → Touch → Back Tap). It needs an internet connection; offline, use the + button in the app.')}
      </p>
    </Sheet>
  )
}
