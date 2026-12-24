'use client'

import { AnimatePresence } from 'framer-motion'
import { CalendarDays, Check, ClipboardPaste, Coins, ListChecks, MapPin, Search, Shapes, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Glyph } from '@/components/CategoryIcon'
import { ExpenseRow, PageSkeleton } from '@/components/ExpenseRow'
import { Flag } from '@/components/Flag'
import { SmartImportSheet } from '@/components/SmartImport'
import { haptic, Pill } from '@/components/ui'
import { costOf, destinationForDate } from '@/lib/budget'
import { withAmount, withDate } from '@/lib/bulkEdit'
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
  const { ready, trip, destinations, expenses, openSheet, importExpenses, deleteExpense, showToast } = useAppState('ready', 'trip', 'destinations', 'expenses', 'openSheet', 'importExpenses', 'deleteExpense', 'showToast')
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
  // Editing several expenses at once.
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [amountText, setAmountText] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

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

  const stopSelecting = () => { setSelecting(false); setPicked(new Set()); setAmountText(null) }
  const pick = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  /** Picks a whole day, or clears it when every expense of that day is already picked. */
  const pickDay = (ids: string[]) => setPicked((p) => {
    const n = new Set(p)
    if (ids.every((id) => n.has(id))) ids.forEach((id) => n.delete(id))
    else ids.forEach((id) => n.add(id))
    return n
  })
  // Long-press an expense (or a day's title) to start selecting with it already picked.
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const pressed = useRef(false)
  const cancelPress = () => { if (press.current) window.clearTimeout(press.current.timer); press.current = null }
  const startPress = (ev: React.PointerEvent, ids: string[]) => {
    if (selecting || !ids.length) return
    cancelPress()
    pressed.current = false
    press.current = {
      x: ev.clientX, y: ev.clientY,
      timer: window.setTimeout(() => {
        press.current = null
        pressed.current = true
        haptic(12)
        setSelecting(true)
        setPicked(new Set(ids))
      }, 450),
    }
  }
  const movePress = (ev: React.PointerEvent) => {
    if (press.current && Math.hypot(ev.clientX - press.current.x, ev.clientY - press.current.y) > 8) cancelPress()
  }
  /** The tap that ends a long-press must not also open the expense. */
  const tapAfterPress = () => { const was = pressed.current; pressed.current = false; return was }
  const pickedList = expenses.filter((e) => picked.has(e.id))
  // The amount is typed in the expenses' own currency when they share one, otherwise in the home currency.
  const bulkCurrency = pickedList.length && pickedList.every((e) => e.currency === pickedList[0].currency) ? pickedList[0].currency : home
  /** Saves the changed expenses, with Undo putting the previous versions back. */
  const apply = async (f: (e: Expense) => Expense, message: string) => {
    const before = pickedList
    if (!before.length) return
    await importExpenses(before.map(f))
    showToast(message, 'success', { label: t('Undo'), run: () => void importExpenses(before) })
  }
  const bulkDate = (date: string) => date && void apply((e) => withDate(e, date), t('{n} expenses updated', { n: pickedList.length }))
  const bulkCategory = (id: string) => id && void apply((e) => ({ ...e, category: id }), t('{n} expenses updated', { n: pickedList.length }))
  const bulkDest = (v: string) => v && void apply(
    (e) => ({ ...e, destinationId: v === 'auto' ? (destinationForDate(destinations, e.date)?.id ?? null) : v === 'none' ? null : v }),
    t('{n} expenses updated', { n: pickedList.length }),
  )
  const bulkAmount = () => {
    const n = Number((amountText ?? '').replace(/,/g, ''))
    if (!(n > 0)) return showToast(t('Enter an amount'), 'error')
    void apply((e) => withAmount(e, n, bulkCurrency, home), t('{n} expenses updated', { n: pickedList.length }))
    setAmountText(null)
  }
  const bulkDelete = async () => {
    const before = pickedList
    setConfirmDelete(false)
    for (const e of before) await deleteExpense(e.id)
    stopSelecting()
    showToast(t('{n} expenses deleted', { n: before.length }), 'success', { label: t('Undo'), run: () => void importExpenses(before) })
  }
  const allPicked = filtered.length > 0 && filtered.every((e) => picked.has(e.id))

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
          <button onClick={() => (selecting ? stopSelecting() : setSelecting(true))} className={`grid size-10 place-items-center rounded-xl ${selecting ? 'bg-aurora text-on-accent' : 'bg-surface-2 text-muted'}`} aria-label={t('Edit several')} aria-pressed={selecting}><ListChecks className="size-4" /></button>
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

      <div className={`px-4 pt-2 ${selecting ? 'pb-52' : ''}`}>
        <p className="num mt-2 text-center text-[11px] text-faint">{t('{n} expenses · {amount}', { n: filtered.length, amount: formatMoney(total, home) })} · {selecting ? t('Tap expenses to select them') : t('Swipe left to delete · right to edit')}</p>
        {visible.map(([date, items]) => {
          const dayTotal = items.filter(({ e }) => !e.excludeFromBudget).reduce((s, { e, part }) => s + costOf(e, trip.meId) / (part?.count ?? 1), 0)
          return (
            <section key={date} className="cv-auto mt-3">
              <div
                className={`flex select-none items-baseline justify-between px-2 pb-1 [-webkit-touch-callout:none] ${selecting ? 'cursor-pointer' : ''}`}
                onPointerDown={(ev) => startPress(ev, [...new Set(items.map(({ e }) => e.id))])} onPointerMove={movePress} onPointerUp={cancelPress} onPointerCancel={cancelPress}
                onContextMenu={(ev) => ev.preventDefault()}
                onClick={() => { if (tapAfterPress()) return; if (selecting) pickDay([...new Set(items.map(({ e }) => e.id))]) }}
              >
                <h3 className="flex items-center gap-1.5 text-[13px] font-bold">
                  {selecting && (() => {
                    const all = items.every(({ e }) => picked.has(e.id))
                    return <span className={`grid size-4 place-items-center rounded border-2 ${all ? 'border-aurora bg-aurora text-on-accent' : 'border-line-strong'}`}>{all && <Check className="size-3" strokeWidth={3} />}</span>
                  })()}
                  {relativeDayLabel(date)}
                </h3>
                <span className="num text-xs font-semibold text-muted">
                  {/* "your share" only when that day has a split expense; otherwise it's simply the day's total */}
                  {items.some(({ e }) => isShared(e)) ? t('your share {amount}', { amount: formatMoney(dayTotal, home) }) : formatMoney(dayTotal, home)}
                </span>
              </div>
              <div
                className="card select-none p-1.5 [-webkit-touch-callout:none]"
                onPointerDown={(ev) => { const id = (ev.target as HTMLElement).closest('[data-expense-id]')?.getAttribute('data-expense-id'); if (id) startPress(ev, [id]) }}
                onPointerMove={movePress} onPointerUp={cancelPress} onPointerCancel={cancelPress}
                onContextMenu={(ev) => { if (!selecting) ev.preventDefault() }}
              >
                <AnimatePresence initial={false}>
                  {items.map(({ e, part }) => selecting ? (
                    <div key={e.id} className={`flex items-center gap-1 rounded-2xl ps-2 ${picked.has(e.id) ? 'bg-aurora/10' : ''}`}>
                      <button onClick={() => pick(e.id)} aria-pressed={picked.has(e.id)} aria-label={t('Select {name}', { name: e.title })}
                        className={`grid size-6 shrink-0 place-items-center rounded-md border-2 ${picked.has(e.id) ? 'border-aurora bg-aurora text-on-accent' : 'border-line-strong'}`}>
                        {picked.has(e.id) && <Check className="size-3.5" strokeWidth={3} />}
                      </button>
                      <div className="min-w-0 flex-1"><ExpenseRow e={e} part={part} home={home} onClick={() => pick(e.id)} /></div>
                    </div>
                  ) : <ExpenseRow key={e.id} e={e} part={part} home={home} swipe onClick={() => { if (!tapAfterPress()) openSheet({ expenseId: e.id }) }} />)}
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

      {selecting && (
        // Covers the tab bar while selecting.
        <div className="fixed inset-x-0 bottom-0 z-[45] border-t border-line bg-bg/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),14px)] backdrop-blur-xl">
          <div className="mx-auto max-w-md space-y-2.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="num font-bold">{t('{n} selected', { n: picked.size })}</span>
              <button onClick={() => setPicked(allPicked ? new Set() : new Set(filtered.map((e) => e.id)))} className="text-xs font-semibold text-aurora">
                {allPicked ? t('Clear') : t('Select all')}
              </button>
            </div>
            <div className={`grid grid-cols-5 gap-1.5 ${picked.size ? '' : 'pointer-events-none opacity-40'}`}>
              <label className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 bg-surface-2 text-[10.5px] font-bold">
                <CalendarDays className="size-4 text-aurora" />{t('Date')}
                <input type="date" value="" onChange={(e) => bulkDate(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Date')} />
              </label>
              <label className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 bg-surface-2 text-[10.5px] font-bold">
                <MapPin className="size-4 text-aurora" />{t('Destination')}
                <select value="" onChange={(e) => bulkDest(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Destination')}>
                  <option value="">{t('Choose…')}</option>
                  <option value="auto">{t('By date (trip plan)')}</option>
                  <option value="none">{t('No destination')}</option>
                  {destinations.filter((d) => !d.deleted).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
              <label className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 bg-surface-2 text-[10.5px] font-bold">
                <Shapes className="size-4 text-aurora" />{t('Category')}
                <select value="" onChange={(e) => bulkCategory(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Category')}>
                  <option value="">{t('Choose…')}</option>
                  {cats.list.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </label>
              <button onClick={() => setAmountText((a) => (a === null ? '' : null))} className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-[10.5px] font-bold ${amountText !== null ? 'bg-aurora/15 text-aurora' : 'bg-surface-2'}`}>
                <Coins className="size-4 text-aurora" />{t('Amount')}
              </button>
              <button onClick={() => setConfirmDelete(true)} className="flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 bg-coral/10 text-[10.5px] font-bold text-coral">
                <Trash2 className="size-4" />{t('Delete')}
              </button>
            </div>
            {amountText !== null && picked.size > 0 && (
              <div className="flex gap-2">
                <input
                  autoFocus type="text" inputMode="decimal" enterKeyHint="done" value={amountText} placeholder={t('Amount in {currency}', { currency: bulkCurrency })}
                  onChange={(e) => setAmountText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && bulkAmount()}
                  className="field num flex-1 py-2.5"
                />
                <button onClick={bulkAmount} className="rounded-xl bg-aurora px-4 text-sm font-bold text-on-accent">{t('Apply')}</button>
              </div>
            )}
            <button onClick={stopSelecting} className="w-full rounded-2xl bg-aurora py-3 font-extrabold text-on-accent">{t('Done')}</button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirmDelete} tone="danger" icon={<Trash2 className="size-5" />}
        title={t('Delete {n} expenses?', { n: picked.size })} message={t('You can undo this right after.')}
        confirmLabel={t('Delete')} cancelLabel={t('Cancel')}
        onConfirm={() => void bulkDelete()} onCancel={() => setConfirmDelete(false)}
      />
      <SmartImportSheet open={importOpen} onClose={() => setImportOpen(false)} />
    </>
  )
}
