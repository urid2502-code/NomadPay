'use client'

import { Check, Info, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useAppState, useT } from '@/lib/client/store'
import { CURRENCIES, currencyInfo, formatMoney } from '@/lib/currencies'
import { Sheet } from './Sheet'
import { haptic } from './ui'

const CIRCLE_COLORS = ['#E8772E', '#D63864', '#4C7EF3', '#C8327A', '#6FA83A', '#3E9C8A', '#8E44AD', '#3D8EDB', '#E0A526', '#2BA6A0']

/** A stable colour per currency code. */
function circleColor(code: string) {
  let h = 0
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return CIRCLE_COLORS[h % CIRCLE_COLORS.length]
}

/** Full-screen currency list: search, a coloured badge per currency and today's rate against the home currency. */
export function CurrencySheet({ open, onClose, value, onPick, first = [] }: {
  open: boolean; onClose: () => void; value: string; onPick: (code: string) => void; first?: string[]
}) {
  const { trip, convert } = useAppState('trip', 'convert')
  const t = useT()
  const [q, setQ] = useState('')
  const home = trip.homeCurrency

  const list = useMemo(() => {
    const pinned = [...new Set(first.filter(Boolean))]
    const rest = CURRENCIES.map((c) => c.code).filter((c) => !pinned.includes(c)).sort((a, b) => currencyInfo(a).name.localeCompare(currencyInfo(b).name))
    const needle = q.trim().toLowerCase()
    return [...pinned, ...rest].filter((code) => {
      if (!needle) return true
      const c = currencyInfo(code)
      return c.code.toLowerCase().includes(needle) || c.name.toLowerCase().includes(needle) || c.symbol.toLowerCase() === needle
    })
  }, [first, q])

  const close = () => { setQ(''); onClose() }
  const homeSymbol = currencyInfo(home).symbol

  return (
    <Sheet open={open} onClose={close} tall bare>
      <div className="flex items-center gap-3 px-4 pb-3">
        <button onClick={close} className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-muted" aria-label={t('Close')}>
          <X className="size-5" />
        </button>
        <h2 className="shrink-0 text-lg font-bold tracking-tight">{t('Currencies')}</h2>
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface-2 px-3.5 ring-aurora/40 focus-within:ring-2">
          <Search className="size-4 shrink-0 text-muted" />
          <input
            value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search currencies')}
            enterKeyHint="search" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line px-4 pb-4" dir="ltr">
        {list.map((code) => {
          const c = currencyInfo(code)
          const { rate } = convert(1, code) // home per 1 unit of `code`
          const perHome = rate > 0 ? 1 / rate : 0
          const badge = [...c.symbol].length <= 2 && c.symbol !== c.code ? c.symbol : c.code
          const on = code === value
          return (
            <button
              key={code}
              onClick={() => { haptic(5); onPick(code); close() }}
              className={`flex w-full items-center gap-3.5 rounded-2xl px-1 py-2.5 text-start active:bg-surface-2 ${on ? 'bg-aurora/5' : ''}`}
            >
              <span
                className={`num grid size-12 shrink-0 place-items-center rounded-full font-bold text-white ${badge.length > 2 ? 'text-sm' : 'text-lg'}`}
                style={{ background: circleColor(code) }}
              >
                {badge}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{c.name}</span>
                <span className="num block truncate text-sm text-muted">
                  {`${homeSymbol}1 ≈ ${formatMoney(perHome, code, { decimals: perHome >= 100 ? 0 : 2 })}`}
                </span>
              </span>
              {on && <Check className="size-5 shrink-0 text-aurora" />}
            </button>
          )
        })}
        {!list.length && <p className="py-10 text-center text-sm text-muted">{t('No currency matches “{q}”', { q })}</p>}
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line px-4 py-3 text-sm text-muted">
          <Info className="size-5 shrink-0" />
          {t('Rates are updated daily and saved for offline use.')}
        </div>
      </div>
    </Sheet>
  )
}
