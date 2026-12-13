'use client'

import { AlertTriangle, BellRing, Check, ChevronRight, Copy, CreditCard, Eye, EyeOff, Globe, Send, Smartphone, Zap } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { useApp, useT } from '@/lib/client/store'
import { Sheet } from './Sheet'

function CopyField({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const [reveal, setReveal] = useState(!secret)
  return (
    <div>
      <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-muted">{label}</div>
      <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-2 p-1.5 ps-3" dir="ltr">
        <code className="num min-w-0 flex-1 truncate text-[13px]">{reveal ? value : '•'.repeat(Math.min(28, value.length))}</code>
        {secret && (
          <button onClick={() => setReveal((v) => !v)} className="grid size-8 place-items-center rounded-lg text-muted hover:text-ink" aria-label={t('Reveal')}>
            {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
        <button
          onClick={async () => { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
          className={`grid size-8 place-items-center rounded-lg ${copied ? 'bg-aurora text-on-accent' : 'bg-surface text-muted hover:text-ink'}`} aria-label={t('Copy')}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </button>
      </div>
    </div>
  )
}

/* ---------- Illustrated iOS Shortcuts screens (always LTR, iOS dark styling) ---------- */

function Phone({ title, children, step }: { title: string; children: ReactNode; step: number }) {
  return (
    <div className="w-[208px] shrink-0 snap-center" dir="ltr">
      <div className="rounded-[30px] border border-white/10 bg-black p-1.5">
        <div className="relative h-[372px] overflow-hidden rounded-[24px] bg-[#1C1C1E] font-sans text-[11px] text-white">
          <div className="flex items-center justify-between px-4 pt-2 text-[9px] font-semibold"><span>9:41</span><span className="h-3.5 w-14 rounded-full bg-black" /><span>100%</span></div>
          <div className="px-3 pt-2 text-[15px] font-bold">{title}</div>
          <div className="space-y-2 px-3 pt-2">{children}</div>
          <div className="absolute bottom-1.5 left-1/2 h-1 w-20 -translate-x-1/2 rounded-full bg-white/60" />
        </div>
      </div>
      <div className="mt-2 text-center text-xs font-semibold text-muted">Step {step}</div>
    </div>
  )
}

const IosRow = ({ icon, label, value, hl }: { icon?: ReactNode; label: string; value?: string; hl?: boolean }) => (
  <div className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${hl ? 'bg-[#0A84FF]/25 ring-1 ring-[#0A84FF]' : 'bg-[#2C2C2E]'}`}>
    {icon}
    <span className="flex-1">{label}</span>
    {value && <span className="text-white/50">{value}</span>}
    <ChevronRight className="size-3 text-white/30" />
  </div>
)

const Var = ({ children }: { children: ReactNode }) => <span className="rounded-md bg-[#0A84FF]/30 px-1.5 py-0.5 font-semibold text-[#64B5FF]">{children}</span>

function IosScreens({ url }: { url: string }) {
  const host = url.replace(/^https?:\/\//, '').slice(0, 26)
  return (
    <div className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2">
      <Phone step={1} title="New Automation">
        <div className="text-[10px] uppercase text-white/40">Personal Automation</div>
        <IosRow icon={<span className="grid size-5 place-items-center rounded-md bg-[#FF9500] text-[10px]">⏰</span>} label="Time of Day" />
        <IosRow icon={<span className="grid size-5 place-items-center rounded-md bg-[#34C759]"><CreditCard className="size-3" /></span>} label="Transaction" hl />
        <IosRow icon={<span className="grid size-5 place-items-center rounded-md bg-[#5856D6] text-[10px]">📍</span>} label="Arrive" />
        <IosRow icon={<span className="grid size-5 place-items-center rounded-md bg-[#FF2D55] text-[10px]">🔋</span>} label="Battery Level" />
      </Phone>
      <Phone step={2} title="Transaction">
        <div className="rounded-xl bg-[#2C2C2E] p-2.5">
          <div className="text-white/50">When I tap</div>
          <div className="mt-1 flex gap-1"><Var>Revolut</Var><Var>Max</Var></div>
        </div>
        <IosRow label="Merchant" value="Any" />
        <IosRow label="Category" value="Any" />
        <div className="flex items-center justify-between rounded-xl bg-[#2C2C2E] px-2.5 py-2"><span>Run Immediately</span><span className="h-4 w-7 rounded-full bg-[#34C759] p-0.5"><span className="ms-auto block size-3 rounded-full bg-white" /></span></div>
        <div className="rounded-xl bg-[#0A84FF] py-2 text-center font-semibold">Next</div>
      </Phone>
      <Phone step={3} title="Get Contents of URL">
        <div className="rounded-xl bg-[#2C2C2E] p-2.5 leading-relaxed">
          <div className="flex items-center gap-1"><Globe className="size-3 text-[#64B5FF]" /> Get contents of</div>
          <div className="truncate text-[#64B5FF]">{host}…/apple-pay</div>
        </div>
        <IosRow label="Method" value="POST" hl />
        <div className="rounded-xl bg-[#2C2C2E] p-2.5">
          <div className="text-white/50">Headers</div>
          <div className="mt-1 flex justify-between"><span>Authorization</span><span className="text-white/60">Bearer ••••</span></div>
        </div>
      </Phone>
      <Phone step={4} title="Request Body · JSON">
        {[['amount', 'Amount'], ['merchant', 'Merchant'], ['card_name', 'Card or Pass'], ['timestamp', 'Current Date']].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between rounded-xl bg-[#2C2C2E] px-2.5 py-2">
            <span className="text-white/70">{k}</span>
            <Var>{v}</Var>
          </div>
        ))}
        <div className="text-[9px] text-white/40">Current Date → Format: ISO 8601</div>
      </Phone>
      <Phone step={5} title="Done ✓">
        <div className="mt-6 rounded-2xl bg-[#2C2C2E]/90 p-3 backdrop-blur">
          <div className="flex items-center gap-1.5 text-[9px] text-white/50"><BellRing className="size-3" />SHORTCUTS · now</div>
          <div className="mt-1 font-semibold">NomadPay</div>
          <div className="text-white/80">Logged 185 THB → ₪19 · Food &amp; Drink · Thailand</div>
        </div>
        <div className="pt-4 text-center text-white/50">Tap your card at 7-Eleven… the expense appears in NomadPay instantly.</div>
      </Phone>
    </div>
  )
}

const FIELDS: [string, string][] = [
  ['amount', 'Shortcut Input › Amount'],
  ['merchant', 'Shortcut Input › Merchant'],
  ['card_name', 'Shortcut Input › Card or Pass'],
  ['currency', 'optional, e.g. THB (auto-detected)'],
  ['timestamp', 'Current Date › ISO 8601'],
]

export function ShortcutGuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { sync, syncNow, showToast } = useApp()
  const t = useT()
  const [origin, setOrigin] = useState('')
  const [testing, setTesting] = useState(false)
  useEffect(() => setOrigin(window.location.origin), [])
  const url = `${origin}/api/webhooks/apple-pay`
  const token = sync.token
  const isLocal = /localhost|127\.0\.0\.1/.test(origin)

  const steps: { title: string; body: string }[] = [
    { title: t('Create a Wallet automation'), body: t('Shortcuts → Automation → + → Transaction. Pick your cards, keep any merchant & category, choose “Run Immediately”.') },
    { title: t('Add “Get Contents of URL”'), body: t('New Blank Automation → add “Get Contents of URL”, paste the Webhook URL and set Method to POST.') },
    { title: t('Add the auth header'), body: t('Under Headers add “Authorization” with the value “Bearer YOUR_TOKEN”.') },
    { title: t('Map the JSON body'), body: t('Add these keys and insert the matching magic variables from Shortcut Input:') },
    { title: t('Optional: confirmation banner'), body: t('Add “Get Dictionary Value” (key: message) → “Show Notification”.') },
  ]

  async function sendTest() {
    if (!token) return
    setTesting(true)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount: '฿89.00', merchant: '7-Eleven Test', card_name: 'Test card', timestamp: new Date().toISOString().slice(0, 16) }),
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

  const curl = `curl -X POST "${url}" \\\n  -H "Authorization: Bearer ${token ?? 'YOUR_TOKEN'}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"amount":"฿185.00","merchant":"7-Eleven","card_name":"Revolut","timestamp":"${new Date().toISOString().slice(0, 16)}"}'`

  return (
    <Sheet open={open} onClose={onClose} tall title={<span className="flex items-center gap-2"><Smartphone className="size-5 text-aurora" />{t('Apple Pay → NomadPay')}</span>}>
      <div className="relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-[#032F30] to-[#0A7075] p-4 text-white">
        <div className="relative z-10 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-aurora/15"><Zap className="size-5 text-aurora" /></div>
          <div>
            <div className="font-bold">{t('Tap card → expense logged')}</div>
            <div className="text-xs text-white/70">{t('Auto destination, live FX to home currency, smart category, Apple Pay badge. Set up in 60 seconds.')}</div>
          </div>
        </div>
      </div>

      {!token && (
        <div className="mb-4 flex gap-2 rounded-2xl border border-amber/40 bg-amber/10 p-3 text-sm">
          <AlertTriangle className="size-4 shrink-0 text-amber" />
          <span>{t('No API token yet. Add the server token in')} <Link className="font-semibold underline" href="/settings">{t('Settings → Cloud sync')}</Link>.</span>
        </div>
      )}
      {isLocal && (
        <div className="mb-4 flex gap-2 rounded-2xl border border-indigo/40 bg-indigo/10 p-3 text-sm">
          <AlertTriangle className="size-4 shrink-0 text-indigo" />
          <span>{t('Your iPhone can’t reach localhost. Deploy (e.g. Vercel + Supabase) or run “npm run dev:lan” and open the app via your computer’s LAN IP or an HTTPS tunnel.')}</span>
        </div>
      )}

      <div className="space-y-3">
        <CopyField label={t('Webhook URL')} value={url} />
        {token && <CopyField label={t('Personal API token')} value={token} secret />}
      </div>

      <div className="mb-2 mt-5 text-[13px] font-bold uppercase tracking-[0.08em] text-muted">{t('Walkthrough')}</div>
      <IosScreens url={url} />

      <ol className="mt-4 space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="num grid size-7 shrink-0 place-items-center rounded-full bg-aurora/15 text-sm font-bold text-aurora">{i + 1}</span>
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold">{s.title}</div>
              <div className="mt-0.5 text-muted">{s.body}</div>
              {i === 3 && (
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

      <button disabled={!token || testing} onClick={sendTest} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-ink py-3.5 font-extrabold text-bg disabled:opacity-40">
        <Send className="size-4 flip-rtl" />{testing ? t('Sending…') : t('Send a test transaction')}
      </button>

      <details className="mt-4 rounded-2xl bg-surface-2 p-3 text-xs">
        <summary className="cursor-pointer font-semibold">{t('cURL / other automations')}</summary>
        <pre className="no-scrollbar mt-2 overflow-x-auto whitespace-pre text-[11px] text-muted" dir="ltr">{curl}</pre>
        <p className="mt-2 text-muted">{t('Also accepts form-data, an X-Api-Token header or ?token=. Optional keys: category, notes, lat, lng. Duplicate taps are ignored.')}</p>
      </details>
    </Sheet>
  )
}
