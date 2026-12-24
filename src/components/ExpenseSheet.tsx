'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Banknote, CalendarDays, CalendarRange, Check, ChevronDown, ChevronRight, CreditCard, Globe2, Landmark, PenLine, Plus, Smartphone, Trash2, Users, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { currentDestination, destinationForDate } from '@/lib/budget'
import { evaluateExpression, hasOperator, groupDigits } from '@/lib/calc'
import { guessCategory, PAYMENT_METHODS } from '@/lib/categories'
import { useCategories } from '@/lib/client/hooks'
import { useApp, useAppState, useT } from '@/lib/client/store'
import { CURRENCIES, currencyInfo, formatMoney, roundMoney } from '@/lib/currencies'
import { diffDays, formatDay, relativeDayLabel, todayISO } from '@/lib/dates'
import { uid } from '@/lib/ids'
import type { CategoryId, Expense, ExpenseSplit, PaymentMethod } from '@/lib/types'
import { CategoryTile } from './CategoryIcon'
import { CurrencySheet } from './CurrencySheet'
import { ConfirmDialog } from './ConfirmDialog'
import { ApplePayBadge } from './ExpenseRow'
import { Flag } from './Flag'
import { applyKey, Keypad } from './Keypad'
import { CategoryEditor } from './CategoryEditor'
import { CategoryGrid } from './CategoryGrid'
import { emitSaved } from '@/lib/client/saveFx'
import { RangeCalendar } from './RangeCalendar'
import { ReceiptField } from './ReceiptField'
import { SplitSheet } from './SplitSheet'
import { Sheet, useKeyboardFrame } from './Sheet'
import { haptic } from './ui'

const METHOD_ICON: Record<PaymentMethod, ReactNode> = {
  apple_pay: <Smartphone className="size-4" />,
  cash: <Banknote className="size-4" />,
  card: <CreditCard className="size-4" />,
  wise_revolut: <Globe2 className="size-4" />,
  transfer: <Landmark className="size-4" />,
}

/** One row of the grouped list: icon, current value, a small label and a chevron. */
function Row({ icon, value, label, onClick, open, tone, trailing }: {
  icon: ReactNode; value: ReactNode; label?: string; onClick: () => void; open?: boolean; tone?: string; trailing?: ReactNode
}) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-start transition-colors active:bg-surface-3 ${open ? 'bg-aurora/5' : ''}`}>
      <span className="grid size-8 shrink-0 place-items-center">{icon}</span>
      <span className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${tone ?? ''}`}>{value}</span>
      {label && <span className="shrink-0 text-xs text-faint">{label}</span>}
      {trailing ?? <ChevronDown className={`size-4 shrink-0 text-faint transition-transform ${open ? 'rotate-180' : ''}`} />}
    </button>
  )
}

/** Expands under a row with a picker. */
/** Opens/closes a section by animating its height. Clipping is on only while it moves, so selection
 *  rings, wiggling or lifted tiles at the edges are never cut off once it is open. */
function Reveal({ show, children }: { show: boolean; children: ReactNode }) {
  return <AnimatePresence initial={false}>{show && <RevealBody key="body">{children}</RevealBody>}</AnimatePresence>
}

function RevealBody({ children }: { children: ReactNode }) {
  const [moving, setMoving] = useState(true)
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
      onAnimationStart={() => setMoving(true)} onAnimationComplete={() => setMoving(false)}
      className={moving ? 'overflow-hidden' : 'overflow-visible'}
    >
      {children}
    </motion.div>
  )
}

export function ExpenseSheet() {
  const sheet = useApp((s) => s.sheet)
  const close = useApp((s) => s.closeSheet)
  // The form colours the top of the sheet (handle included) with the category's colour.
  const [tint, setTint] = useState<string>()
  return (
    <Sheet open={sheet.open} onClose={close} tall bare tint={tint} keyboardOver>
      {sheet.open && <ExpenseForm key={sheet.expenseId ?? JSON.stringify(sheet.prefill ?? {})} onTint={setTint} />}
    </Sheet>
  )
}

const nowTime = () => new Date().toTimeString().slice(0, 5)

function ExpenseForm({ onTint }: { onTint: (tint: string) => void }) {
  const { sheet, trip, destinations, expenses, convert, saveExpense, deleteExpense, closeSheet, showToast, saveTrip } = useAppState('sheet', 'trip', 'destinations', 'expenses', 'convert', 'saveExpense', 'deleteExpense', 'closeSheet', 'showToast', 'saveTrip')
  const t = useT()
  const cats = useCategories()
  const existing = sheet.expenseId ? expenses.find((e) => e.id === sheet.expenseId) : undefined
  const base: Partial<Expense> | undefined = existing ?? sheet.prefill
  const today = todayISO()
  const home = trip.homeCurrency

  const initialDate = base?.date ?? today
  const initialDest = base?.destinationId !== undefined
    ? base.destinationId
    : (destinationForDate(destinations, initialDate) ?? currentDestination(destinations, initialDate))?.id ?? null
  const destCurrency = (id: string | null) => destinations.find((d) => d.id === id)?.currency

  const [expr, setExpr] = useState(base?.amount ? String(base.amount) : '')
  // New expenses default to the local currency of the country you're in (without one, the last currency used, then home).
  const [currency, setCurrency] = useState(() => base?.currency ?? destCurrency(initialDest) ?? localStorage.getItem('np-last-currency') ?? home)
  const [currencyTouched, setCurrencyTouched] = useState(!!base?.currency)
  const [category, setCategory] = useState<CategoryId>(base?.category ?? 'food')
  const [categoryTouched, setCategoryTouched] = useState(!!base?.category)
  const [title, setTitle] = useState(base?.title ?? '')
  const [date, setDate] = useState(initialDate)
  // Not editable in the UI: kept only so expenses on the same day stay in the order they were logged.
  const [time] = useState(base?.time ?? nowTime())
  const [destId, setDestId] = useState<string | null>(initialDest)
  const [destTouched, setDestTouched] = useState(!!existing)
  const [method, setMethod] = useState<PaymentMethod>(() => base?.paymentMethod ?? (localStorage.getItem('np-last-method') as PaymentMethod | null) ?? 'cash')
  // Extras are no longer editable here, but values on existing expenses are kept when saving.
  const tags = base?.tags ?? []
  const [notes, setNotes] = useState(base?.notes ?? '')
  const [noteOpen, setNoteOpen] = useState(!!base?.notes)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const [receipt, setReceipt] = useState<string | undefined>(base?.receipt)
  const exclude = base?.excludeFromBudget ?? false
  const [spreadUntil, setSpreadUntil] = useState(base?.spreadUntil ?? '')
  // "Spread across days" is a toggle: on, the calendar takes a first and a last day.
  const [spreadOn, setSpreadOn] = useState(!!base?.spreadUntil)
  const location = base?.location
  const [manualRate, setManualRate] = useState(existing?.rateSource === 'manual' ? String(existing.rate) : '')
  const [splitOn, setSplitOn] = useState(!!base?.split)
  // Shares hold only the people in the split (members with a 0 entry are dropped on save).
  const [split, setSplitState] = useState<ExpenseSplit>(base?.split
    ? { ...base.split, shares: Object.fromEntries(Object.entries(base.split.shares).filter(([, v]) => v > 0)) }
    // A new split starts with only you selected; tap the others in.
    : { paidBy: trip.meId, mode: 'equal', shares: { [trip.meId]: 1 } })
  const setSplit = (fn: (s: ExpenseSplit) => ExpenseSplit) => setSplitState(fn)
  const [splitOpen, setSplitOpen] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [addingCategory, setAddingCategory] = useState(false)
  const [picker, setPicker] = useState<'category' | 'method' | null>(null)
  const [currencyOpen, setCurrencyOpen] = useState(false)
  const [textFocus, setTextFocus] = useState(false)
  const [keypadOpen, setKeypadOpen] = useState(true)
  const [dateOpen, setDateOpen] = useState(false)

  useEffect(() => {
    if (destTouched) return
    const d = destinationForDate(destinations, date)
    if (d && d.id !== destId) {
      setDestId(d.id)
      if (!currencyTouched) setCurrency(d.currency)
    }
  }, [date, destTouched, destinations, destId, currencyTouched])

  const amount = useMemo(() => evaluateExpression(expr.replace(/[÷×−+.]$/, '')) ?? 0, [expr])
  const info = currencyInfo(currency)

  const conversion = useMemo(() => {
    const manual = parseFloat(manualRate)
    if (Number.isFinite(manual) && manual > 0) return { rate: manual, source: 'manual' as const }
    if (existing && existing.currency === currency) return { rate: existing.rate, source: existing.rateSource }
    const c = convert(1, currency)
    return { rate: c.rate, source: c.source }
  }, [manualRate, existing, currency, convert])
  const homeAmount = roundMoney(amount * conversion.rate)
  const spreadDays = spreadUntil && spreadUntil > date ? diffDays(date, spreadUntil) + 1 : 1

  const sharedPeople = Object.entries(split.shares).filter(([, v]) => v > 0)
  const shareSum = sharedPeople.reduce((s, [, v]) => s + v, 0)
  const splitError = !splitOn ? null
    : sharedPeople.length < 1 ? t('Pick at least one person')
      : split.mode === 'exact' && Math.abs(shareSum - amount) > 0.01 ? t('{amount} left to assign', { amount: formatMoney(amount - shareSum, currency, { decimals: 2 }) })
        : split.mode === 'percent' && Math.abs(shareSum - 100) > 0.01 ? t('{amount} left to assign', { amount: `${roundMoney(100 - shareSum)}%` })
          : null

  const canSave = amount > 0 && !splitError
  // "Noa", "Noa, Dan", "Noa, Dan +2": the others in the split (or everyone, if you're not in it).
  const splitNames = (() => {
    const ids = sharedPeople.map(([id]) => id).filter((id) => id !== trip.meId)
    const names = (ids.length ? ids : sharedPeople.map(([id]) => id)).map((id) => trip.people.find((p) => p.id === id)?.name ?? '?')
    return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')
  })()

  const save = async (ev?: { currentTarget: Element }) => {
    if (!canSave) return
    haptic(18)
    const btn = ev?.currentTarget.getBoundingClientRect()
    const now = Date.now()
    const e: Expense = {
      id: existing?.id ?? uid('exp'),
      title: title.trim() || cats.meta(category).label,
      amount: roundMoney(amount, info.decimals),
      currency,
      homeAmount,
      rate: conversion.rate,
      rateSource: conversion.source,
      date,
      time,
      destinationId: destId,
      category,
      paymentMethod: method,
      source: existing?.source ?? sheet.prefill?.source ?? 'manual',
      cardName: existing?.cardName ?? sheet.prefill?.cardName,
      tags,
      notes: notes.trim() || undefined,
      receipt,
      excludeFromBudget: exclude,
      spreadUntil: spreadUntil && spreadUntil > date ? spreadUntil : undefined,
      split: splitOn ? { ...split, shares: Object.fromEntries(sharedPeople) } : undefined,
      location,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    localStorage.setItem('np-last-method', method)
    localStorage.setItem('np-last-currency', currency)
    await saveExpense(e)
    closeSheet()
    if (btn) emitSaved({ id: e.id, category, amountText: formatMoney(homeAmount, home, { decimals: homeAmount >= 100 ? 0 : undefined }), from: { x: btn.left + btn.width / 2, y: btn.top + btn.height / 2 } })
    showToast(`${existing ? t('Updated') : t('Saved')} · ${formatMoney(homeAmount, home)} ${cats.meta(category).label}`, 'success')
  }

  const remove = async () => {
    if (!existing) return
    await deleteExpense(existing.id)
    closeSheet()
    showToast(t('Deleted “{title}”', { title: existing.title }), 'info', { label: t('Undo'), run: () => void saveExpense({ ...existing, deleted: undefined }) })
  }

  const dest = destinations.find((d) => d.id === destId)
  const catColor = cats.meta(category).color
  const keyboard = useKeyboardFrame()
  const tint = `color-mix(in srgb, ${catColor} 16%, var(--surface))`
  useEffect(() => onTint(tint), [tint, onTint])
  const fullDay = (iso: string) => formatDay(iso, { weekday: 'short', month: 'short', day: 'numeric' })
  // "Today · Dec 17", "Yesterday · Dec 16", otherwise "Mon, Dec 14".
  const dateLabel = spreadDays > 1
    ? `${formatDay(date)} – ${formatDay(spreadUntil)}`
    : relativeDayLabel(date, today) === fullDay(date) ? fullDay(date) : `${relativeDayLabel(date, today)} · ${formatDay(date)}`
  const display = groupDigits(expr || '0')
  const fontSize = display.length > 14 ? 'text-3xl' : display.length > 9 ? 'text-4xl' : 'text-[52px]'
  const quickCurrencies = [...new Set([dest?.currency, home, 'USD', currency].filter(Boolean) as string[])]
  const focusProps = {
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      setTextFocus(true)
      // Once the keyboard has slid up and the sheet has moved above it, keep the field in view.
      const el = e.currentTarget
      setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 350)
    },
    onBlur: () => setTextFocus(false),
  }

  return (
    <>
      <CurrencySheet
        open={currencyOpen} onClose={() => setCurrencyOpen(false)} value={currency} first={quickCurrencies}
        onPick={(code) => { setCurrency(code); setCurrencyTouched(true); setManualRate('') }}
      />
      <ConfirmDialog
        open={confirmRemove} title={t('Delete “{title}”?', { title: existing?.title ?? '' })}
        confirmLabel={t('Delete')} cancelLabel={t('Cancel')} icon={<Trash2 className="size-5" />}
        onConfirm={() => { setConfirmRemove(false); void remove() }} onCancel={() => setConfirmRemove(false)}
      />
      <SplitSheet
        open={splitOpen}
        onClose={() => {
          setSplitOpen(false)
          // Only you, and you paid: that's not a split.
          if (sharedPeople.length <= 1 && sharedPeople.every(([id]) => id === trip.meId) && split.paidBy === trip.meId) setSplitOn(false)
        }}
        onRemove={() => { setSplitOn(false); setSplitOpen(false) }}
        split={split} setSplit={setSplit} people={trip.people} meId={trip.meId}
        amount={amount} homeAmount={homeAmount} home={home} currency={currency} decimals={info.decimals} error={splitError}
      />
      <div className="shrink-0 transition-colors duration-300" style={{ background: tint }}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pb-1" dir="ltr" onPointerDownCapture={() => setKeypadOpen(false)}>
          <button onClick={closeSheet} className="grid size-12 shrink-0 place-items-center justify-self-start rounded-full bg-surface/70 text-muted" aria-label={t('Close')}>
            <X className="size-5" />
          </button>
          <label className="relative inline-flex min-w-0 max-w-[52vw] items-center gap-1.5 rounded-full bg-surface/70 px-3 py-1.5 text-[13px] font-semibold">
            <Flag d={dest ?? { flag: '🌍' }} size="xs" />
            <span className="truncate" dir="auto">{dest?.name ?? t('No destination')}</span>
            <ChevronDown className="size-3.5 text-muted" />
            <select
              className="absolute inset-0 opacity-0" value={destId ?? ''} aria-label={t('Destination')}
              onChange={(e) => {
                const id = e.target.value || null
                setDestId(id)
                setDestTouched(true)
                if (!currencyTouched && !existing) setCurrency(destCurrency(id) ?? home)
              }}
            >
              {destinations.map((d) => <option key={d.id} value={d.id}>{d.flag} {d.name}</option>)}
              <option value="">{t('No destination')}</option>
            </select>
          </label>
          <div className="flex items-center gap-2 justify-self-end">
            <motion.button
              whileTap={{ scale: 0.92 }} disabled={!canSave} onClick={(ev) => void save(ev)}
              aria-label={existing ? t('Update') : t('Save')}
              className="grid size-12 place-items-center rounded-full text-white shadow-lg transition-opacity disabled:opacity-35"
              style={{ background: catColor, boxShadow: `0 6px 18px ${catColor}55` }}
            >
              <Check className="size-[22px]" strokeWidth={2.8} />
            </motion.button>
          </div>
        </div>

        {/* Category (left) and amount (right), on one line */}
        <div className="flex flex-col px-4 pb-4 pt-3">
          <div className="flex w-full items-center gap-3" dir="ltr">
            <button
              onClick={() => { setPicker((p) => (p === 'category' ? null : 'category')); setDateOpen(false); setKeypadOpen(false); haptic(5) }}
              aria-label={`${t('Category')}: ${cats.meta(category).label}`}
              className="shrink-0"
            >
              <CategoryTile color={catColor} glyph={cats.meta(category).glyph} className={`size-12 rounded-full ring-offset-2 transition ${picker === 'category' ? 'ring-2' : ''}`} glyphClass="size-6" />
            </button>
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
              <button data-amount onClick={() => { setKeypadOpen((v) => !v); haptic(5) }} aria-label={t('Amount')} className={`min-w-0 rounded-2xl px-1.5 ${keypadOpen ? '' : 'bg-surface/50'}`}>
                <motion.span key={display.length} initial={{ scale: 0.97 }} animate={{ scale: 1 }} className={`num font-display block ${fontSize} font-extrabold tracking-tight ${keypadOpen ? '' : 'text-muted'}`}>
                  {display}
                </motion.span>
              </button>
              {/* Currency: a square chip in the category colour, right of the amount */}
              <button
                onClick={() => { setCurrencyOpen(true); setPicker(null); setDateOpen(false); setKeypadOpen(false); haptic(5) }}
                aria-label={`${t('Currency')}: ${currency}`}
                className="num flex h-12 min-w-12 shrink-0 flex-col items-center justify-center rounded-2xl px-2 font-bold leading-none text-white shadow-md transition-transform active:scale-95"
                style={{ background: catColor, boxShadow: `0 4px 14px ${catColor}44` }}
              >
                {info.symbol && info.symbol !== currency && info.symbol.length <= 3 && <span className="mb-0.5 text-[11px] opacity-80">{info.symbol}</span>}
                <span className="text-[15px]">{currency}</span>
              </button>
            </div>
          </div>
          <div className="num mt-1 flex min-h-5 w-full flex-wrap items-center justify-end gap-1.5 text-sm text-muted">
            {hasOperator(expr) && amount > 0 && <span className="font-semibold text-ink">= {formatMoney(amount, currency, { decimals: info.decimals ? 2 : 0 })}</span>}
            {currency !== home ? (
              <>
                <span className="font-semibold text-aurora">≈ {formatMoney(homeAmount, home, { decimals: homeAmount < 1000 ? 2 : 0 })}</span>
                <span className="text-faint" dir="ltr">· 1 {currency} = {conversion.rate < 0.01 ? conversion.rate.toFixed(6) : conversion.rate.toFixed(4)} {home}</span>
                <span className={`rounded px-1 text-[10px] font-bold uppercase ${conversion.source === 'live' ? 'bg-aurora/15 text-aurora' : conversion.source === 'manual' ? 'bg-indigo/15 text-indigo' : 'bg-amber/15 text-amber'}`}>{t(conversion.source)}</span>
              </>
            ) : !hasOperator(expr) && <span className="text-faint">{t('Home currency')}</span>}
          </div>
          {sheet.prefill?.source === 'apple_pay' && <div className="mt-1.5 self-end"><ApplePayBadge /></div>}
        </div>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3"
        // The keyboard slides over the sheet: leave room under the last row so it can still be scrolled into view.
        style={keyboard ? { paddingBottom: keyboard.below + 12 } : undefined}
        // Tapping anything except the amount puts the keypad away; tapping the amount toggles it.
        onPointerDownCapture={(e) => { if (!(e.target as HTMLElement).closest('[data-amount]')) setKeypadOpen(false) }}
      >
        {/* Category picker (opened from the icon next to the amount) */}
    <Reveal show={picker === 'category'}>
          <CategoryGrid
            // "Misc" gives way to "Add"; it still shows on an expense that already uses it.
            list={cats.list.filter((c) => c.id !== 'other' || category === 'other')} selected={category} open={picker === 'category'}
            onPick={(id) => { setCategory(id); setCategoryTouched(true); setPicker(null); haptic(5) }}
            onReorder={(ids) => saveTrip({ categoryOrder: ids })}
            onAdd={() => setAddingCategory(true)}
          />
          <CategoryEditor
            open={addingCategory} onClose={() => setAddingCategory(false)}
            onSaved={(id) => { setCategory(id); setCategoryTouched(true); setPicker(null) }}
          />
        </Reveal>

        {/* What it was, with an optional note */}
        <div className="mt-3 rounded-2xl bg-surface-2 ring-aurora/40 transition-shadow focus-within:ring-2">
          <div className="flex items-center gap-3 ps-3.5 pe-2">
            <PenLine className="size-5 shrink-0 text-aurora" />
          <input
              className="h-14 min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-faint" placeholder={t('What was it? ({category})', { category: cats.meta(category).label })} value={title} dir="auto" {...focusProps}
              enterKeyHint="done" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              onChange={(e) => {
                setTitle(e.target.value)
                if (!categoryTouched) {
                  const g = guessCategory(e.target.value)
                  if (g !== 'other') setCategory(g)
                }
              }}
            />
            {!noteOpen && (
              <button onClick={() => { setNoteOpen(true); setTimeout(() => noteRef.current?.focus(), 30) }} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-3/60 px-3 py-1.5 text-[13px] font-semibold text-muted">
                <Plus className="size-3.5" />{t('Note')}
              </button>
            )}
          </div>
          {noteOpen && (
            <div className="border-t border-line px-3.5 py-2">
              <textarea
                ref={noteRef} rows={2} value={notes} dir="auto" {...focusProps}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('Add a note')}
                className="block w-full resize-none bg-transparent text-sm outline-none placeholder:text-faint"
              />
            </div>
          )}
        </div>

        {/* When */}
        <div className="mt-3 overflow-hidden rounded-2xl bg-surface-2">
          <div className="flex items-center gap-3 ps-3.5 pe-2">
            <button onClick={() => { setDateOpen((v) => !v); setPicker(null) }} className="flex h-14 min-w-0 flex-1 items-center gap-3 text-start">
              {spreadDays > 1 ? <CalendarRange className="size-5 shrink-0 text-aurora" /> : <CalendarDays className="size-5 shrink-0 text-aurora" />}
              <span className="num truncate text-[15px] font-semibold">{dateLabel}</span>
            </button>
            <button
              onClick={() => {
                haptic(6); setPicker(null)
                if (spreadOn) { setSpreadOn(false); setSpreadUntil('') }
                else { setSpreadOn(true); setDateOpen(true) }
              }}
              aria-pressed={spreadOn}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors active:scale-95 ${spreadOn ? 'bg-aurora text-on-accent' : 'bg-surface-3 text-ink'}`}
            >
              {spreadDays > 1 ? t('{n} days', { n: spreadDays }) : t('Spread across days')}
              {spreadOn && <X className="size-3.5 opacity-80" aria-label={t('Remove')} />}
            </button>
          </div>
          {/* Average per day (per night for accommodation) */}
          {spreadDays > 1 && amount > 0 && (
            <div className="num -mt-2 pb-2.5 ps-[46px] text-xs text-muted">
              ≈ <span className="font-semibold text-ink">{formatMoney(homeAmount / spreadDays, home, { decimals: 2 })}</span>
              {category === 'accommodation' ? t('/night') : t('/day')}
              {currency !== home && <> · {formatMoney(amount / spreadDays, currency, { decimals: info.decimals ? 2 : 0 })}{category === 'accommodation' ? t('/night') : t('/day')}</>}
            </div>
          )}
          <Reveal show={dateOpen}>
            <div className="px-2 pb-2">
              <RangeCalendar spread={spreadOn} start={date} end={spreadUntil} onChange={(start, end) => { setDate(start); setSpreadUntil(end) }} />
              <button onClick={() => setDateOpen(false)} className="mt-2 w-full rounded-xl bg-surface py-2 text-sm font-bold text-aurora">{t('Done')}</button>
            </div>
          </Reveal>
        </div>

        {/* Details */}
        <div className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface-2">
          <div>
            <Row
              open={picker === 'method'} onClick={() => { setPicker((p) => (p === 'method' ? null : 'method')); setDateOpen(false) }}
              icon={<span className="text-aurora [&>svg]:size-5">{METHOD_ICON[method]}</span>}
              value={t(PAYMENT_METHODS.find((p) => p.id === method)?.label ?? '')} label={t('Paid with')}
            />
            <Reveal show={picker === 'method'}>
              <div className="mx-2 mb-2 divide-y divide-line overflow-hidden rounded-xl bg-surface">
                {PAYMENT_METHODS.map((p) => (
                  <button key={p.id} onClick={() => { setMethod(p.id); setPicker(null); haptic(5) }} className="flex w-full items-center gap-3 px-3.5 py-3 text-start text-sm font-semibold active:bg-surface-3">
                    <span className="text-muted">{METHOD_ICON[p.id]}</span>
                    <span className="flex-1">{t(p.label)}</span>
                    {method === p.id && <Check className="size-4 text-aurora" />}
                  </button>
                ))}
              </div>
            </Reveal>
          </div>
          <Row
            onClick={() => { setSplitOn(true); setSplitOpen(true); setDateOpen(false); setPicker(null); haptic(6) }}
            icon={<Users className={`size-5 ${splitOn && splitError ? 'text-amber' : 'text-aurora'}`} />}
            value={splitOn ? (splitError ?? t('Split with {names}', { names: splitNames })) : t('Split with friends')}
            tone={splitOn ? (splitError ? 'text-amber' : 'text-aurora') : undefined}
            label={splitOn && !splitError ? t('Split') : undefined}
            trailing={<ChevronRight className="size-4 shrink-0 text-faint rtl:rotate-180" />}
          />
          <ReceiptField row value={receipt} onChange={setReceipt} />
        </div>
        {/* Delete lives at the bottom, away from ✓, and asks first: next to ✓ it was easy to hit by mistake. */}
        {existing && (
          <button onClick={() => { setConfirmRemove(true); haptic(6) }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-coral/10 py-3 text-sm font-bold text-coral">
            <Trash2 className="size-4" />{t('Delete expense')}
          </button>
        )}

      </div>

      <div className="safe-bottom bg-surface px-4">
        <AnimatePresence initial={false}>
          {keypadOpen && !textFocus && (
            <motion.div
              initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 44 }}
              className="-mx-4 overflow-hidden border-t border-line px-4 pt-2" dir="ltr"
            >
              <div className="flex justify-end pb-1">
                <button onClick={() => setKeypadOpen(false)} className="grid h-7 w-10 place-items-center rounded-full text-muted active:bg-surface-2" aria-label={t('Hide keypad')}>
                  <ChevronDown className="size-5" />
                </button>
              </div>
              <div className="pb-2.5"><Keypad onKey={(k) => setExpr((x) => applyKey(x, k))} /></div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  )
}
