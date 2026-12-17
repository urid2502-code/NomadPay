'use client'

import { AnimatePresence } from 'framer-motion'
import { ClipboardPaste, Search, SlidersHorizontal, X } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { Glyph } from '@/components/CategoryIcon'
import { ExpenseRow, PageSkeleton } from '@/components/ExpenseRow'
import { Flag } from '@/components/Flag'
import { SmartImportSheet } from '@/components/SmartImport'
import { Pill } from '@/components/ui'
import { costOf } from '@/lib/budget'
import { PAYMENT_METHODS } from '@/lib/categories'
import { useCategories } from '@/lib/client/hooks'
import { useAppState, useT } from '@/lib/client/store'
import { asset } from '@/lib/config'
import { formatMoney } from '@/lib/currencies'
import { eachDay, relativeDayLabel } from '@/lib/dates'
import { isShared } from '@/lib/split'
import type { CategoryId, Expense, PaymentMethod } from '@/lib/types'

type Special = 'excluded' | 'shared' | 'spread'
const SPECIALS: [Special, string][] = [['shared', 'Shared'], ['spread', 'Spread'], ['excluded', 'Excluded']]
const DAYS_PER_PAGE = 10

type FeedItem = { e: Expense; part?: { index: number; count: number } }

export default function FeedPage() {
  const { ready, trip, destinations, expenses, openSheet } = useAppState('ready', 'trip', 'destinations', 'expenses', 'openSheet')
  const t = useT()
  const cats = useCategories()
  const [q, setQ] = useState('')
  const [dest, setDest] = useState<string>('all')
  const [cat, setCat] = useState<CategoryId | null>(null)
  const [tag, setTag] = useState<string | null>(null)
  const [method, setMethod] = useState<PaymentMethod | null>(null)
  const [special, setSpecial] = useState<Special | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const home = trip.homeCurrency

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('import') === '1') {
      setImportOpen(true)
      window.history.replaceState(null, '', asset('/feed/'))
    }
  }, [])

  const allTags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const e of expenses) for (const x of e.tags) counts.set(x, (counts.get(x) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x)
  }, [expenses])

  // Typing stays instant; the (larger) list re-filters right after.
  const query = useDeferredValue(q)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return expenses.filter((e) => {
      if (dest !== 'all' && e.destinationId !== dest) return false
      if (cat && e.category !== cat) return false
      if (tag && !e.tags.includes(tag)) return false
      if (method && e.paymentMethod !== method) return false
      if (from && (e.spreadUntil ?? e.date) < from) return false
      if (to && e.date > to) return false
      if (special === 'excluded' && !e.excludeFromBudget) return false
      if (special === 'shared' && !isShared(e)) return false
      if (special === 'spread' && !e.spreadUntil) return false
      if (!needle) return true
      return [e.title, e.notes, e.cardName, ...e.tags, cats.meta(e.category).label, e.currency].some((s) => s?.toLowerCase().includes(needle))
    })
  }, [expenses, query, dest, cat, tag, method, from, to, special, cats])

  // One group per day. An expense spread across days shows on each of its days, with that day's share.
  const groups = useMemo(() => {
    const map = new Map<string, FeedItem[]>()
    for (const e of filtered) {
      const days = e.spreadUntil && e.spreadUntil > e.date ? eachDay(e.date, e.spreadUntil) : [e.date]
      days.forEach((day, i) => {
        if ((from && day < from) || (to && day > to)) return
        const item: FeedItem = { e, part: days.length > 1 ? { index: i + 1, count: days.length } : undefined }
        const list = map.get(day)
        if (list) list.push(item)
        else map.set(day, [item])
      })
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
  }, [filtered, from, to])

  // Render day groups in pages as the user scrolls, so long trips open instantly.
  const [pages, setPages] = useState(1)
  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => setPages(1), [query, dest, cat, tag, method, from, to, special])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setPages((p) => p + 1) }, { rootMargin: '600px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [groups.length, pages])
  const visible = groups.slice(0, pages * DAYS_PER_PAGE)

  const total = filtered.reduce((s, e) => s + e.homeAmount, 0)
  const activeFilters = [dest !== 'all', cat, tag, method, special, from || to].filter(Boolean).length
  const clear = () => { setDest('all'); setCat(null); setTag(null); setMethod(null); setSpecial(null); setFrom(''); setTo('') }

  if (!ready) return <PageSkeleton />

  return (
    <>
      <AppHeader page={t('Feed')}>
        <div className="mt-2.5 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input className="field py-2 ps-9" placeholder={t('Search merchant, #tag, note…')} value={q} onChange={(e) => setQ(e.target.value)} dir="auto" />
            {q && <button onClick={() => setQ('')} className="absolute end-2 top-1/2 -translate-y-1/2 text-muted" aria-label={t('Clear')}><X className="size-4" /></button>}
          </div>
          <button onClick={() => setShowFilters((v) => !v)} className={`relative grid size-10 place-items-center rounded-xl ${showFilters ? 'bg-ink text-bg' : 'bg-surface-2 text-muted'}`} aria-label={t('Filters')}>
            <SlidersHorizontal className="size-4" />
            {activeFilters > 0 && <span className="num absolute -end-1 -top-1 grid size-4 place-items-center rounded-full bg-aurora text-[10px] font-bold text-on-accent">{activeFilters}</span>}
          </button>
          <button onClick={() => setImportOpen(true)} className="grid size-10 place-items-center rounded-xl bg-surface-2 text-muted" aria-label={t('Smart import')}><ClipboardPaste className="size-4" /></button>
        </div>
        {showFilters && (
          <div className="mt-2.5 space-y-2">
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              <Pill active={dest === 'all'} onClick={() => setDest('all')} color="var(--accent)">{t('All places')}</Pill>
              {destinations.map((d) => <Pill key={d.id} active={dest === d.id} color={d.gradient[0]} onClick={() => setDest(dest === d.id ? 'all' : d.id)}><Flag d={d} size="xs" />{d.name}</Pill>)}
            </div>
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              {cats.list.map((c) => <Pill key={c.id} active={cat === c.id} color={c.color} onClick={() => setCat(cat === c.id ? null : c.id)}><Glyph glyph={c.glyph} className="size-3.5" />{c.label}</Pill>)}
            </div>
            {allTags.length > 0 && (
              <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
                {allTags.map((x) => <Pill key={x} active={tag === x} color="var(--steel)" onClick={() => setTag(tag === x ? null : x)}><span dir="ltr">{x}</span></Pill>)}
              </div>
            )}
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
              {PAYMENT_METHODS.map((p) => <Pill key={p.id} active={method === p.id} color="var(--steel)" onClick={() => setMethod(method === p.id ? null : p.id)}>{t(p.label)}</Pill>)}
              {SPECIALS.map(([id, label]) => <Pill key={id} active={special === id} color="var(--gold)" onClick={() => setSpecial(special === id ? null : id)}>{t(label)}</Pill>)}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted">{t('From')}</span>
              <input type="date" className="field num flex-1 py-1.5 text-xs" value={from} onChange={(e) => setFrom(e.target.value)} />
              <span className="text-muted">{t('To')}</span>
              <input type="date" className="field num flex-1 py-1.5 text-xs" value={to} onChange={(e) => setTo(e.target.value)} />
              {activeFilters > 0 && <button onClick={clear} className="shrink-0 font-semibold text-coral">{t('Clear')}</button>}
            </div>
          </div>
        )}
      </AppHeader>

      <div className="px-4 pt-2">
        <p className="num mt-2 text-center text-[11px] text-faint">{t('{n} expenses · {amount}', { n: filtered.length, amount: formatMoney(total, home) })} · {t('Swipe left to delete · right to edit')}</p>
        {visible.map(([date, items]) => {
          const dayTotal = items.filter(({ e }) => !e.excludeFromBudget).reduce((s, { e, part }) => s + costOf(e, trip.meId) / (part?.count ?? 1), 0)
          return (
            <section key={date} className="cv-auto mt-3">
              <div className="flex items-baseline justify-between px-2 pb-1">
                <h3 className="text-[13px] font-bold">{relativeDayLabel(date)}</h3>
                <span className="num text-xs font-semibold text-muted">
                  {/* "your share" only when that day has a split expense; otherwise it's simply the day's total */}
                  {items.some(({ e }) => isShared(e)) ? t('your share {amount}', { amount: formatMoney(dayTotal, home) }) : formatMoney(dayTotal, home)}
                </span>
              </div>
              <div className="card p-1.5">
                <AnimatePresence initial={false}>
                  {items.map(({ e, part }) => <ExpenseRow key={e.id} e={e} part={part} home={home} swipe onClick={() => openSheet({ expenseId: e.id })} />)}
                </AnimatePresence>
              </div>
            </section>
          )
        })}
        {visible.length < groups.length && <div ref={sentinel} className="h-px" />}
        {groups.length === 0 && (
          <div className="mt-16 text-center">
            <div className="text-4xl">🧾</div>
            <div className="mt-2 font-semibold">{expenses.length ? t('Nothing here') : t('No expenses yet')}</div>
            <div className="text-sm text-muted">{expenses.length ? t('Try another search or clear the filters.') : t('Tap + to log your first expense.')}</div>
          </div>
        )}
      </div>

      <SmartImportSheet open={importOpen} onClose={() => setImportOpen(false)} />
    </>
  )
}
