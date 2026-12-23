'use client'

import { motion } from 'framer-motion'
import { CalendarDays, Check, ChevronDown, Coins, Images, ListChecks, MapPin, Pencil, ScanText, Shapes } from 'lucide-react'
import { useMemo, useState } from 'react'
import { destinationForDate } from '@/lib/budget'
import { useCategories } from '@/lib/client/hooks'
import { useAppState, useT } from '@/lib/client/store'
import { CURRENCIES, formatMoney, roundMoney } from '@/lib/currencies'
import { addDays, formatDay } from '@/lib/dates'
import { uid } from '@/lib/ids'
import { mergePages, parseTravelSpendPage, type TravelSpendRow } from '@/lib/travelspend'
import type { Expense } from '@/lib/types'
import { CategoryIcon } from './CategoryIcon'
import { Flag } from './Flag'
import { Sheet } from './Sheet'

/** `group` is the date read from the screenshot ('' when none): rows stay in their group while you set a date. */
type Row = TravelSpendRow & { key: string; group: string; include: boolean; existing: boolean; repeat?: boolean; readTitle: string
  /** Chosen destination; undefined = the one the trip has on that date, null = none. */
  destId?: string | null }

/** Import a TravelSpend trip from screenshots of its Entries list: read on-device, review, then save in one go. */
export function TravelSpendImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { trip, destinations, expenses, convert, importExpenses, showToast } = useAppState('trip', 'destinations', 'expenses', 'convert', 'importExpenses', 'showToast')
  const t = useT()
  const cats = useCategories()
  const home = trip.homeCurrency
  const [reading, setReading] = useState<{ index: number; count: number; progress: number } | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [listCurrency, setListCurrency] = useState<string>(home)
  const [saving, setSaving] = useState(false)
  // Editing several rows at once: rows picked here get the same date, destination or amount.
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [amountText, setAmountText] = useState<string | null>(null)

  const stopSelecting = () => { setSelecting(false); setPicked(new Set()); setAmountText(null) }
  const close = () => { if (!reading && !saving) { setRows(null); stopSelecting(); onClose() } }

  async function read(files: File[]) {
    if (!files.length) return
    setReading({ index: 0, count: files.length, progress: 0 })
    try {
      const { ocrWords } = await import('@/lib/client/ocr')
      const pages = await ocrWords(files, (index, progress) => setReading({ index, count: files.length, progress }))
      let carry = ''
      const parsed = pages.map((p) => {
        const out = parseTravelSpendPage(p, carry)
        carry = out.lastDate
        return out.rows
      })
      const merged = mergePages(parsed)
      if (!merged.length) {
        showToast(t('No TravelSpend expenses found in these screenshots'), 'error')
        return
      }
      // Already in NomadPay: same day and same amount (in either currency).
      const isExisting = (r: TravelSpendRow) => expenses.some((e) => e.date === r.date && (Math.abs(e.amount - (r.original?.amount ?? r.amount)) < 0.01 || Math.abs(e.homeAmount - r.amount) < 0.01))
      setRows(merged.map((r, i) => {
        const existing = isExisting(r)
        return { ...r, key: `${i}`, group: r.date, existing, include: !existing && !!r.date, readTitle: r.title }
      }))
    } catch {
      showToast(t('Could not read the screenshots (the first time needs a connection)'), 'error')
    } finally {
      setReading(null)
    }
  }

  const toggle = (key: string) => setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, include: !r.include } : r)))
  /** Dating an undated row: untick it if that day already has the same row (it was read from another screenshot too). */
  const dated = (rs: Row[], r: Row, date: string): Row => {
    const repeat = !!date && rs.some((o) => o.key !== r.key && o.group !== '' && o.date === date && o.title === r.title && Math.abs(o.amount - r.amount) < 0.01)
    return { ...r, date, repeat, include: !!date && !r.existing && !repeat }
  }
  /** The title as read can be fixed before importing (screenshots sometimes cut or misread it). */
  const setTitle = (key: string, title: string) => setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, title } : r)))
  const setDest = (key: string, destId: string | null) => setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, destId } : r)))
  const destOf = (r: Row) =>
    r.destId !== undefined ? (destinations.find((d) => d.id === r.destId && !d.deleted) ?? null) : r.date ? destinationForDate(destinations, r.date) : null
  const setDate = (key: string, date: string) => setRows((rs) => rs && rs.map((r) => (r.key === key ? dated(rs, r, date) : r)))
  const pick = (key: string) => setPicked((p) => { const n = new Set(p); if (n.has(key)) n.delete(key); else n.add(key); return n })
  const editPicked = (f: (r: Row, rs: Row[]) => Row) => setRows((rs) => rs && rs.map((r) => (picked.has(r.key) ? f(r, rs) : r)))
  /** Moves the picked rows to that day (rows already dated keep their tick; undated ones get the usual rule). */
  const bulkDate = (date: string) => date && editPicked((r, rs) => {
    const d = dated(rs, r, date)
    return { ...d, group: date, include: r.date ? r.include && !d.repeat : d.include }
  })
  const bulkCategory = (id: string) => id && editPicked((r) => ({ ...r, category: id as Row['category'] }))
  const bulkDest = (v: string) => v && editPicked((r) => ({ ...r, destId: v === 'auto' ? undefined : v === 'none' ? null : v }))
  const bulkAmount = () => {
    const n = Number((amountText ?? '').replace(',', '.'))
    if (!(n > 0)) return showToast(t('Enter an amount'), 'error')
    editPicked((r) => ({ ...r, amount: roundMoney(n), original: undefined }))
    setAmountText(null)
  }
  /** Same date for every row the screenshots gave no day for. */
  const setUndated = (date: string) => setRows((rs) => rs && rs.map((r) => (r.group === '' ? dated(rs, r, date) : r)))

  const chosen = rows?.filter((r) => r.include && r.date) ?? []
  const liveDests = destinations.filter((d) => !d.deleted)
  const groups = useMemo(() => {
    const m = new Map<string, Row[]>()
    for (const r of rows ?? []) m.set(r.group, [...(m.get(r.group) ?? []), r])
    // Rows still needing a date first, then the newest day first (as in TravelSpend).
    return [...m].sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : b.localeCompare(a)))
  }, [rows])
  // Days to offer for undated rows: the days found, plus the day after the latest (TravelSpend lists newest first,
  // so rows above the first day header usually belong to a later day).
  const suggestions = useMemo(() => {
    const found = [...new Set((rows ?? []).map((r) => r.group).filter(Boolean))].sort().reverse()
    return found.length ? [addDays(found[0], 1), ...found].slice(0, 6) : []
  }, [rows])

  function toExpense(r: Row): Expense {
    const fromList = listCurrency === home ? { homeAmount: r.amount, rate: 1, source: 'manual' as const } : convert(r.amount, listCurrency)
    const homeAmount = roundMoney(fromList.homeAmount)
    const paid = r.original && r.original.currency !== listCurrency ? r.original : { amount: r.amount, currency: listCurrency }
    const now = Date.now()
    return {
      id: uid('exp'), title: r.title.trim() || r.readTitle, amount: paid.amount, currency: paid.currency, homeAmount,
      rate: paid.amount ? homeAmount / paid.amount : 1,
      // TravelSpend's own conversion is kept as a fixed rate.
      rateSource: paid.currency === listCurrency ? fromList.source : 'manual',
      date: r.date, destinationId: destOf(r)?.id ?? null,
      category: r.category, paymentMethod: r.paymentMethod, source: 'import', tags: ['travelspend'],
      excludeFromBudget: false, createdAt: now, updatedAt: now,
    }
  }

  async function save() {
    if (!chosen.length) return
    setSaving(true)
    try {
      await importExpenses(chosen.map(toExpense))
      showToast(t('{count} expenses imported', { count: String(chosen.length) }), 'success')
      setRows(null)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open} onClose={close} tall
      title={t('Import from TravelSpend')}
      footer={rows ? (selecting ? (
        <div className="space-y-2.5" data-no-sheet-drag>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="num font-bold">{t('{n} selected', { n: picked.size })}</span>
            <button
              onClick={() => setPicked(picked.size === rows.length ? new Set() : new Set(rows.map((r) => r.key)))}
              className="text-xs font-semibold text-aurora"
            >
              {picked.size === rows.length ? t('Clear') : t('Select all')}
            </button>
          </div>
          <div className={`grid grid-cols-4 gap-2 ${picked.size ? '' : 'pointer-events-none opacity-40'}`}>
            <label className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl bg-surface-2 text-[11px] font-bold">
              <CalendarDays className="size-4 text-aurora" />{t('Date')}
              <input type="date" value="" onChange={(e) => bulkDate(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Date')} />
            </label>
            <label className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl bg-surface-2 text-[11px] font-bold">
              <MapPin className="size-4 text-aurora" />{t('Destination')}
              <select value="" onChange={(e) => bulkDest(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Destination')}>
                <option value="">{t('Choose…')}</option>
                <option value="auto">{t('By date (trip plan)')}</option>
                <option value="none">{t('No destination')}</option>
                {liveDests.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <label className="relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl bg-surface-2 text-[11px] font-bold">
              <Shapes className="size-4 text-aurora" />{t('Category')}
              <select value="" onChange={(e) => bulkCategory(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Category')}>
                <option value="">{t('Choose…')}</option>
                {cats.list.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
            <button onClick={() => setAmountText((a) => (a === null ? '' : null))} className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold ${amountText !== null ? 'bg-aurora/15 text-aurora' : 'bg-surface-2'}`}>
              <Coins className="size-4 text-aurora" />{t('Amount')}
            </button>
          </div>
          {amountText !== null && picked.size > 0 && (
            <div className="flex gap-2">
              <input
                autoFocus type="text" inputMode="decimal" enterKeyHint="done" value={amountText} placeholder={t('Amount in {currency}', { currency: listCurrency })}
                onChange={(e) => setAmountText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && bulkAmount()}
                className="field num flex-1 py-2.5"
              />
              <button onClick={bulkAmount} className="rounded-xl bg-aurora px-4 text-sm font-bold text-on-accent">{t('Apply')}</button>
            </div>
          )}
          <button onClick={stopSelecting} className="w-full rounded-2xl bg-aurora py-3 font-extrabold text-on-accent">{t('Done')}</button>
        </div>
      ) : (
        <button disabled={!chosen.length || saving} onClick={save} className="w-full rounded-2xl bg-aurora py-3.5 font-extrabold text-on-accent disabled:opacity-40">
          {t('Import {count} expenses', { count: String(chosen.length) })}
        </button>
      )) : undefined}
    >
      {!rows && (
        <>
          <ol className="space-y-2 text-sm text-muted">
            <li><b className="text-ink">1.</b> {t('In TravelSpend, open the trip’s Entries list.')}</li>
            <li><b className="text-ink">2.</b> {t('Take screenshots while scrolling down, about half a screen each time, so every row is fully visible in one of them. Repeated rows are skipped.')}</li>
            <li><b className="text-ink">3.</b> {t('Choose them all here, check the list and import.')}</li>
          </ol>
          <label className={`mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-aurora/50 bg-aurora/5 py-8 text-center ${reading ? 'pointer-events-none' : ''}`}>
            {reading ? (
              <>
                <ScanText className="size-7 animate-pulse text-aurora" />
                <div className="num text-sm font-semibold">{t('Reading screenshot {n} of {count}…', { n: String(reading.index + 1), count: String(reading.count) })}</div>
                <div className="h-1.5 w-44 overflow-hidden rounded-full bg-surface-3">
                  <motion.div className="h-full bg-aurora" animate={{ width: `${((reading.index + reading.progress) / reading.count) * 100}%` }} />
                </div>
              </>
            ) : (
              <>
                <Images className="size-7 text-aurora" />
                <div className="font-bold">{t('Choose screenshots')}</div>
                <div className="text-xs text-muted">{t('Read on your device. Nothing is uploaded.')}</div>
              </>
            )}
            <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; void read(fs) }} />
          </label>
        </>
      )}

      {rows && (
        <>
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-muted">
              {t('{count} expenses found', { count: String(rows.length) })}
              {rows.some((r) => r.existing) && <> · {t('{count} already in NomadPay', { count: String(rows.filter((r) => r.existing).length) })}</>}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <button onClick={() => (selecting ? stopSelecting() : setSelecting(true))} className="flex items-center gap-1 text-xs font-semibold text-aurora">
                <ListChecks className="size-3.5" />{selecting ? t('Done') : t('Edit several')}
              </button>
              <button onClick={() => { setRows(null); stopSelecting() }} className="text-xs font-semibold text-aurora">{t('Start over')}</button>
            </div>
          </div>
          <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-sm">
            <span className="text-muted">{t('TravelSpend amounts are in')}</span>
            <select value={listCurrency} onChange={(e) => setListCurrency(e.target.value)} className="bg-transparent text-end font-semibold">
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.code}</option>)}
            </select>
          </label>
          {liveDests.length > 0 && (
            <label className="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-sm">
              <span className="text-muted">{t('Destination for all')}</span>
              <select
                value="" onChange={(e) => { const v = e.target.value; if (v) setRows((rs) => rs && rs.map((r) => ({ ...r, destId: v === 'auto' ? undefined : v === 'none' ? null : v }))) }}
                className="max-w-[55%] bg-transparent text-end font-semibold" dir="auto"
              >
                <option value="">{t('Choose…')}</option>
                <option value="auto">{t('By date (trip plan)')}</option>
                <option value="none">{t('No destination')}</option>
                {liveDests.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
          )}

          {groups.map(([date, list]) => (
            <div key={date || 'none'} className="mt-4">
              <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wider text-faint">
                {date ? formatDay(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : t('Date not found')}
                {!date && <span className="normal-case tracking-normal">{t('Set a date to import')}</span>}
              </div>
              {!date && suggestions.length > 0 && (
                <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1" data-no-sheet-drag>
                  <span className="shrink-0 self-center text-[11px] text-muted">{t('All on')}</span>
                  {suggestions.map((s) => (
                    <button key={s} onClick={() => setUndated(s)} className={`num shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${list.every((r) => r.date === s) ? 'bg-aurora text-on-accent' : 'bg-surface-2 text-ink'}`}>
                      {formatDay(s, { weekday: 'short', day: 'numeric', month: 'short' })}
                    </button>
                  ))}
                </div>
              )}
              <div className="card divide-y divide-line overflow-hidden">
                {list.map((r) => (
                  <div key={r.key} className={`flex items-center gap-3 px-3 py-2.5 ${selecting ? (picked.has(r.key) ? 'bg-aurora/10' : '') : r.include ? '' : 'opacity-50'}`}>
                    {selecting ? (
                      <button onClick={() => pick(r.key)} aria-pressed={picked.has(r.key)} aria-label={t('Select {name}', { name: r.title })}
                        className={`grid size-6 shrink-0 place-items-center rounded-md border-2 ${picked.has(r.key) ? 'border-aurora bg-aurora text-on-accent' : 'border-line-strong'}`}>
                        {picked.has(r.key) && <Check className="size-3.5" strokeWidth={3} />}
                      </button>
                    ) : (
                      <button onClick={() => (r.date ? toggle(r.key) : showToast(t('Set a date to import'), 'info'))} aria-pressed={r.include} aria-label={r.title}
                        className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${r.include ? 'border-aurora bg-aurora text-on-accent' : 'border-line-strong'}`}>
                        {r.include && <Check className="size-3.5" strokeWidth={3} />}
                      </button>
                    )}
                    <CategoryIcon id={r.category} size="sm" />
                    <div className="min-w-0 flex-1">
                      <label className="group flex items-center gap-1.5 rounded-md focus-within:bg-surface-2" data-no-sheet-drag>
                        <input
                          value={r.title} dir="auto" enterKeyHint="done" aria-label={t('Title')}
                          onChange={(e) => setTitle(r.key, e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                          onBlur={(e) => !e.target.value.trim() && setTitle(r.key, r.readTitle)}
                          className="min-w-0 flex-1 truncate bg-transparent py-0.5 text-left text-sm font-semibold outline-none focus:px-1"
                        />
                        <Pencil className="size-3 shrink-0 text-faint group-focus-within:text-aurora" aria-hidden />
                      </label>
                      <div className="truncate text-[11px] text-muted">
                        {cats.meta(r.category).label} · {r.paymentLabel || r.paymentMethod}
                        {r.existing && <span className="text-amber"> · {t('Already in NomadPay')}</span>}
                        {r.repeat && <span className="text-amber"> · {t('Already in this import')}</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {r.group === '' && (
                          // A visible chip with the real date input stretched invisibly over it: an empty iOS date input
                          // collapses to nothing, and the picker must stay mounted while its wheel spins.
                          <label className={`num relative inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${r.date ? 'bg-aurora/15 text-aurora' : 'bg-amber/15 text-amber'}`} data-no-sheet-drag>
                            <CalendarDays className="size-3.5" />
                            {r.date ? formatDay(r.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : t('Pick a date')}
                            <input type="date" value={r.date} onChange={(e) => setDate(r.key, e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label={t('Pick a date')} />
                          </label>
                        )}
                        {(() => {
                          const d = destOf(r)
                          return (
                            // Same trick as the date: the real select is stretched invisibly over a visible chip.
                            <label className={`relative inline-flex h-8 max-w-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${d ? 'bg-surface-2 text-ink' : 'bg-amber/15 text-amber'}`} data-no-sheet-drag>
                              {d ? <Flag d={d} size="xs" /> : <MapPin className="size-3.5" />}
                              <span className="truncate" dir="auto">{d ? d.name : t('No destination')}</span>
                              <ChevronDown className="size-3 shrink-0 opacity-60" />
                              <select
                                value={d?.id ?? ''} aria-label={t('Destination')}
                                onChange={(e) => setDest(r.key, e.target.value || null)}
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              >
                                <option value="">{t('No destination')}</option>
                                {liveDests.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                              </select>
                            </label>
                          )
                        })()}
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="num text-sm font-bold">{formatMoney(r.amount, listCurrency, { decimals: 2 })}</div>
                      {r.original && r.original.currency !== listCurrency && <div className="num text-[11px] text-muted">{formatMoney(r.original.amount, r.original.currency, { decimals: 2 })}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </Sheet>
  )
}
