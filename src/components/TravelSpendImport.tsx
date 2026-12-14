'use client'

import { motion } from 'framer-motion'
import { Check, Images, ScanText } from 'lucide-react'
import { useMemo, useState } from 'react'
import { destinationForDate } from '@/lib/budget'
import { useCategories } from '@/lib/client/hooks'
import { useAppState, useT } from '@/lib/client/store'
import { CURRENCIES, formatMoney, roundMoney } from '@/lib/currencies'
import { formatDay } from '@/lib/dates'
import { uid } from '@/lib/ids'
import { mergePages, parseTravelSpendPage, type TravelSpendRow } from '@/lib/travelspend'
import type { Expense } from '@/lib/types'
import { CategoryIcon } from './CategoryIcon'
import { Sheet } from './Sheet'

type Row = TravelSpendRow & { key: string; include: boolean; existing: boolean }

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

  const close = () => { if (!reading && !saving) { setRows(null); onClose() } }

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
        return { ...r, key: `${i}`, existing, include: !existing && !!r.date }
      }))
    } catch {
      showToast(t('Could not read the screenshots (the first time needs a connection)'), 'error')
    } finally {
      setReading(null)
    }
  }

  const toggle = (key: string) => setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, include: !r.include } : r)))
  const setDate = (key: string, date: string) => setRows((rs) => rs && rs.map((r) => (r.key === key ? { ...r, date, include: !!date } : r)))

  const chosen = rows?.filter((r) => r.include && r.date) ?? []
  const groups = useMemo(() => {
    const m = new Map<string, Row[]>()
    for (const r of rows ?? []) m.set(r.date, [...(m.get(r.date) ?? []), r])
    return [...m]
  }, [rows])

  function toExpense(r: Row): Expense {
    const fromList = listCurrency === home ? { homeAmount: r.amount, rate: 1, source: 'manual' as const } : convert(r.amount, listCurrency)
    const homeAmount = roundMoney(fromList.homeAmount)
    const paid = r.original && r.original.currency !== listCurrency ? r.original : { amount: r.amount, currency: listCurrency }
    const now = Date.now()
    return {
      id: uid('exp'), title: r.title, amount: paid.amount, currency: paid.currency, homeAmount,
      rate: paid.amount ? homeAmount / paid.amount : 1,
      // TravelSpend's own conversion is kept as a fixed rate.
      rateSource: paid.currency === listCurrency ? fromList.source : 'manual',
      date: r.date, destinationId: destinationForDate(destinations, r.date)?.id ?? null,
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
      footer={rows ? (
        <button disabled={!chosen.length || saving} onClick={save} className="w-full rounded-2xl bg-aurora py-3.5 font-extrabold text-on-accent disabled:opacity-40">
          {t('Import {count} expenses', { count: String(chosen.length) })}
        </button>
      ) : undefined}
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
            <button onClick={() => setRows(null)} className="shrink-0 text-xs font-semibold text-aurora">{t('Start over')}</button>
          </div>
          <label className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-sm">
            <span className="text-muted">{t('TravelSpend amounts are in')}</span>
            <select value={listCurrency} onChange={(e) => setListCurrency(e.target.value)} className="bg-transparent text-end font-semibold">
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.code}</option>)}
            </select>
          </label>

          {groups.map(([date, list]) => (
            <div key={date || 'none'} className="mt-4">
              <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wider text-faint">
                {date ? formatDay(date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : t('Date not found')}
                {!date && <span className="normal-case tracking-normal">{t('Set a date to import')}</span>}
              </div>
              <div className="card divide-y divide-line">
                {list.map((r) => (
                  <div key={r.key} className={`flex items-center gap-3 px-3 py-2.5 ${r.include ? '' : 'opacity-50'}`}>
                    <button onClick={() => r.date && toggle(r.key)} aria-pressed={r.include} aria-label={r.title}
                      className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${r.include ? 'border-aurora bg-aurora text-on-accent' : 'border-line-strong'}`}>
                      {r.include && <Check className="size-3.5" strokeWidth={3} />}
                    </button>
                    <CategoryIcon id={r.category} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-left text-sm font-semibold" dir="auto">{r.title}</div>
                      <div className="truncate text-[11px] text-muted">
                        {cats.meta(r.category).label} · {r.paymentLabel || r.paymentMethod}
                        {r.existing && <span className="text-amber"> · {t('Already in NomadPay')}</span>}
                      </div>
                      {!r.date && <input type="date" className="field mt-1 py-1 text-xs" onChange={(e) => setDate(r.key, e.target.value)} />}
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
