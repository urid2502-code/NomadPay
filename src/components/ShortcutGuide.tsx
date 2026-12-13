'use client'

import { AlertTriangle, Check, Copy, Send, Zap } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { useAppState, useT } from '@/lib/client/store'
import { API_BASE } from '@/lib/config'
import { Sheet } from './Sheet'

/** One-time Apple Pay setup. Apple doesn't let websites create Wallet automations, so this is the shortest path:
 * the personal key lives in the link (no headers) and only amount + merchant are sent; the server fills the rest. */
export function ShortcutGuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sync, syncNow, showToast } = useAppState('sync', 'syncNow', 'showToast')
  const t = useT()
  const [copied, setCopied] = useState(false)
  const [testing, setTesting] = useState(false)
  const token = sync.hookToken
  const link = token ? `${API_BASE}/apple-pay?token=${encodeURIComponent(token)}` : ''

  const copy = async () => {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const sendTest = async () => {
    setTesting(true)
    try {
      const res = await fetch(link, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: '₪1.00', merchant: 'NomadPay test' }),
      })
      const json = (await res.json()) as { message?: string; error?: string }
      showToast(json.message ?? json.error ?? `HTTP ${res.status}`, res.ok ? 'success' : 'error')
      await syncNow()
    } catch {
      showToast(t('Webhook unreachable'), 'error')
    } finally {
      setTesting(false)
    }
  }

  const steps: { title: string; body: string; fields?: boolean }[] = [
    { title: t('Create the automation'), body: t('Shortcuts → Automation → + → Transaction. Pick your cards, choose “Run Immediately” → Next → New Blank Automation.') },
    { title: t('Add “Get Contents of URL”'), body: t('Search for the action and paste your link into it.') },
    { title: t('Send two values'), body: t('Tap the arrow on the action: Method POST, Request Body JSON, add two Text fields. For each value tap “Shortcut Input” and pick:'), fields: true },
    { title: t('See a confirmation (recommended)'), body: t('Add “Show Notification” with “Contents of URL” – after every payment you’ll see what was logged, or what went wrong.') },
    { title: t('Done'), body: t('Pay once with Apple Pay – the expense appears in NomadPay with the right trip, currency and category.') },
  ]

  return (
    <Sheet open={open} onClose={onClose} tall title={t('Apple Pay → NomadPay')}>
      <div className="mb-4 rounded-3xl bg-gradient-to-br from-[var(--lg-deep)] to-[var(--lg-dark)] p-4 text-white">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/15"><Zap className="size-5" /></span>
          <div>
            <div className="font-bold">{t('Tap your card – the expense logs itself')}</div>
            <div className="text-xs text-white/75">{t('Apple only allows this through a Shortcuts automation, so it takes one minute to set up once.')}</div>
          </div>
        </div>
      </div>

      {!token ? (
        <div className="flex gap-2 rounded-2xl border border-amber/40 bg-amber/10 p-3 text-sm">
          <AlertTriangle className="size-4 shrink-0 text-amber" />
          <span>{t('Sign in with Google to get your personal key:')} <Link className="font-semibold underline" href="/settings">{t('Settings → Account')}</Link></span>
        </div>
      ) : (
        <>
          <button onClick={copy} className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-extrabold ${copied ? 'bg-aurora/15 text-aurora' : 'bg-aurora text-on-accent'}`}>
            {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
            {copied ? t('Link copied') : t('Copy my link')}
          </button>
          <p className="mt-1.5 px-1 text-center text-[11px] text-muted">{t('The link contains your personal key – keep it private.')}</p>

          <ol className="mt-5 space-y-3.5">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-aurora/15 text-sm font-bold text-aurora">{i + 1}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-semibold">{s.title}</div>
                  <div className="mt-0.5 text-muted">{s.body}</div>
                  {s.fields && (
                    <div className="mt-2 overflow-hidden rounded-xl border border-line" dir="ltr">
                      {[['amount', 'Amount'], ['merchant', 'Merchant']].map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-xs last:border-0">
                          <code className="font-semibold text-aurora">{k}</code>
                          <span className="rounded-md bg-[#0A84FF]/20 px-1.5 py-0.5 font-semibold text-[#64B5FF]">{t(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>

          <button disabled={testing} onClick={sendTest} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 py-3 text-sm font-bold disabled:opacity-50">
            <Send className="size-4 flip-rtl" />{testing ? t('Sending…') : t('Send a test transaction')}
          </button>
        </>
      )}
    </Sheet>
  )
}
