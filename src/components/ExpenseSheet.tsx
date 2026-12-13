'use client'

import { AnimatePresence, motion } from 'framer-motion'
import {
  Banknote, CalendarDays, CalendarRange, Check, ChevronDown, CreditCard, Globe2, Landmark, PenLine, Smartphone, Trash2, Users, X,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { currentDestination, destinationForDate } from '@/lib/budget'
import { evaluateExpression, hasOperator } from '@/lib/calc'
import { guessCategory, PAYMENT_METHODS } from '@/lib/categories'
import { useCategories } from '@/lib/client/hooks'
import { useApp, useT } from '@/lib/client/store'
import { CURRENCIES, currencyInfo, formatMoney, roundMoney } from '@/lib/currencies'
import { addDays, diffDays, relativeDayLabel, todayISO } from '@/lib/dates'
import { uid } from '@/lib/ids'
import type { CategoryId, Expense, ExpenseSplit, PaymentMethod, SplitMode } from '@/lib/types'
import { Glyph } from './CategoryIcon'
import { ApplePayBadge } from './ExpenseRow'
import { Flag } from './Flag'
import { applyKey, Keypad } from './Keypad'
import { Sheet } from './Sheet'
import { haptic, Pill, Segmented, Toggle } from './ui'

const METHOD_ICON: Record<PaymentMethod, ReactNode> = {
  apple_pay: <Smartphone className="size-4" />,
  cash: <Banknote className="size-4" />,
  card: <CreditCard className="size-4" />,
  wise_revolut: <Globe2 className="size-4" />,
  transfer: <Landmark className="size-4" />,
}

/** Compact "label + current value" button that opens an inline picker below it. */
function SelectButton({ label, value, icon, active, onClick }: { label: string; value: string; icon: ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex w-full min-w-0 items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-start ${active ? 'border-aurora/60 bg-aurora/10' : 'border-line bg-surface-2'}`}>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</span>
        <span className="block truncate text-sm font-bold">{value}</span>
      </span>
      <ChevronDown className={`size-4 shrink-0 text-muted transition-transform ${active ? 'rotate-180' : ''}`} />
    </button>
  )
}

export function ExpenseSheet() {
  const sheet = useApp((s) => s.sheet)
  const close = useApp((s) => s.closeSheet)
  return (
    <Sheet open={sheet.open} onClose={close} tall bare>
      {sheet.open && <ExpenseForm key={sheet.expenseId ?? JSON.stringify(sheet.prefill ?? {})} />}
    </Sheet>
  )
}

const nowTime = () => new Date().toTimeString().slice(0, 5)

function ExpenseForm() {
  const { sheet, trip, destinations, expenses, convert, saveExpense, deleteExpense, closeSheet, showToast } = useApp()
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
  const [currency, setCurrency] = useState(base?.currency ?? destCurrency(initialDest) ?? home)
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
  const notes = base?.notes ?? ''
  const receipt = base?.receipt
  const exclude = base?.excludeFromBudget ?? false
  const [spreadUntil, setSpreadUntil] = useState(base?.spreadUntil ?? '')
  const location = base?.location
  const [manualRate, setManualRate] = useState(existing?.rateSource === 'manual' ? String(existing.rate) : '')
  const [splitOn, setSplitOn] = useState(!!base?.split)
  const [split, setSplit] = useState<ExpenseSplit>(base?.split ?? {
    paidBy: trip.meId, mode: 'equal', shares: Object.fromEntries(trip.people.map((p) => [p.id, 1])),
  })
  const [picker, setPicker] = useState<'category' | 'method' | 'currency' | null>(null)
  const [textFocus, setTextFocus] = useState(false)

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

  const setMode = (mode: SplitMode) => {
    const ids = sharedPeople.length ? sharedPeople.map(([id]) => id) : trip.people.map((p) => p.id)
    const each = mode === 'equal' ? 1 : mode === 'percent' ? roundMoney(100 / ids.length) : roundMoney(amount / ids.length, info.decimals)
    setSplit({ ...split, mode, shares: Object.fromEntries(trip.people.map((p) => [p.id, ids.includes(p.id) ? each : 0])) })
  }

  const save = async () => {
    if (!canSave) return
    haptic(18)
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
    await saveExpense(e)
    closeSheet()
    showToast(`${existing ? t('Updated') : t('Saved')} · ${formatMoney(homeAmount, home)} ${cats.meta(category).label}`, 'success')
  }

  const remove = async () => {
    if (!existing) return
    await deleteExpense(existing.id)
    closeSheet()
    showToast(t('Deleted “{title}”', { title: existing.title }), 'info', { label: t('Undo'), run: () => void saveExpense({ ...existing, deleted: undefined }) })
  }

  const dest = destinations.find((d) => d.id === destId)
  const display = expr || '0'
  const fontSize = display.length > 14 ? 'text-3xl' : display.length > 9 ? 'text-4xl' : 'text-[52px]'
  const quickCurrencies = [...new Set([dest?.currency, home, 'USD', currency].filter(Boolean) as string[])]
  const focusProps = { onFocus: () => setTextFocus(true), onBlur: () => setTextFocus(false) }

  return (
    <>
      <div className="flex items-center gap-2 px-5 pb-2">
        <label className="relative inline-flex min-w-0 items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-semibold">
          <Flag d={dest ?? { flag: '🌍' }} size="xs" />
          <span className="truncate">{dest?.name ?? t('No destination')}</span>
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
        <label className="relative inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-[13px] font-semibold">
          <CalendarDays className="size-3.5 text-muted" />
          <span className="num">{relativeDayLabel(date, today)}</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="absolute inset-0 opacity-0" aria-label={t('Date')} />
        </label>
        <div className="ms-auto flex items-center gap-1.5">
          {existing && (
            <button onClick={remove} className="grid size-9 place-items-center rounded-full bg-coral/10 text-coral" aria-label={t('Delete')}>
              <Trash2 className="size-4" />
            </button>
          )}
          <button onClick={closeSheet} className="grid size-9 place-items-center rounded-full bg-surface-2 text-muted" aria-label={t('Close')}>
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3">
        <div className="flex flex-col items-center pb-1 pt-2">
          <div className="flex items-baseline gap-2" dir="ltr">
            <button onClick={() => setPicker((p) => (p === 'currency' ? null : 'currency'))} className="rounded-xl bg-surface-2 px-2.5 py-1 text-base font-bold text-muted transition-colors hover:text-ink">
              {info.symbol} <span className="text-xs">{currency}</span>
            </button>
            <motion.span key={display.length} initial={{ scale: 0.97 }} animate={{ scale: 1 }} className={`num font-display ${fontSize} font-extrabold tracking-tight`}>
              {display}
            </motion.span>
          </div>
          <div className="num mt-1 flex min-h-5 flex-wrap items-center justify-center gap-1.5 text-sm text-muted">
            {hasOperator(expr) && amount > 0 && <span className="font-semibold text-ink">= {formatMoney(amount, currency, { decimals: info.decimals ? 2 : 0 })}</span>}
            {currency !== home ? (
              <>
                <span className="font-semibold text-aurora">≈ {formatMoney(homeAmount, home, { decimals: homeAmount < 1000 ? 2 : 0 })}</span>
                <span className="text-faint" dir="ltr">· 1 {currency} = {conversion.rate < 0.01 ? conversion.rate.toFixed(6) : conversion.rate.toFixed(4)} {home}</span>
                <span className={`rounded px-1 text-[10px] font-bold uppercase ${conversion.source === 'live' ? 'bg-aurora/15 text-aurora' : conversion.source === 'manual' ? 'bg-indigo/15 text-indigo' : 'bg-amber/15 text-amber'}`}>{t(conversion.source)}</span>
              </>
            ) : !hasOperator(expr) && <span className="text-faint">{t('Home currency')}</span>}
          </div>
          {sheet.prefill?.source === 'apple_pay' && <div className="mt-1.5"><ApplePayBadge /></div>}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <SelectButton
              active={picker === 'category'} onClick={() => setPicker((p) => (p === 'category' ? null : 'category'))}
              label={t('Category')} value={cats.meta(category).label}
              icon={<span className="grid size-8 place-items-center rounded-lg" style={{ background: `${cats.meta(category).color}26`, color: cats.meta(category).color }}><Glyph glyph={cats.meta(category).glyph} className="size-4" /></span>}
            />
          </div>
          <SelectButton
            active={picker === 'method'} onClick={() => setPicker((p) => (p === 'method' ? null : 'method'))}
            label={t('Paid with')} value={t(PAYMENT_METHODS.find((p) => p.id === method)?.label ?? '')}
            icon={<span className="grid size-8 place-items-center rounded-lg bg-surface text-muted">{METHOD_ICON[method]}</span>}
          />
          <SelectButton
            active={picker === 'currency'} onClick={() => setPicker((p) => (p === 'currency' ? null : 'currency'))}
            label={t('Currency')} value={currency}
            icon={<span className="grid size-8 place-items-center rounded-lg bg-surface text-sm font-extrabold text-muted">{info.symbol}</span>}
          />
        </div>

        <AnimatePresence initial={false}>
          {picker === 'currency' && (
            <motion.div key="cur" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
              <div className="mt-2 max-h-64 divide-y divide-line overflow-y-auto overscroll-contain rounded-2xl bg-surface-2" dir="ltr">
                {[...quickCurrencies, ...CURRENCIES.map((c) => c.code).filter((c) => !quickCurrencies.includes(c))].map((code) => (
                  <button
                    key={code}
                    onClick={() => { setCurrency(code); setCurrencyTouched(true); setPicker(null); setManualRate(''); haptic(5) }}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-start text-sm active:bg-surface-3"
                  >
                    <span className="w-8 text-center font-extrabold text-muted">{currencyInfo(code).symbol}</span>
                    <span className="font-bold">{code}</span>
                    <span className="flex-1 truncate text-muted">{currencyInfo(code).name}</span>
                    {code === currency && <Check className="size-4 text-aurora" />}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
          {picker === 'category' && (
            <motion.div key="cat" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
              <div className="grid grid-cols-4 gap-1.5 pt-2">
                {cats.list.map((c) => {
                  const on = category === c.id
                  return (
                    <button
                      key={c.id}
                      onClick={() => { setCategory(c.id); setCategoryTouched(true); setPicker(null); haptic(5) }}
                      className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2.5 ${on ? 'ring-2' : 'bg-surface-2 active:bg-surface-3'}`}
                      style={on ? { background: `${c.color}22`, ['--tw-ring-color' as string]: c.color } : undefined}
                    >
                      <span className="grid size-9 place-items-center rounded-xl" style={{ background: `${c.color}26`, color: c.color }}><Glyph glyph={c.glyph} className="size-[18px]" /></span>
                      <span className="line-clamp-2 text-center text-[11px] font-semibold leading-tight">{c.label}</span>
                    </button>
                  )
                })}
              </div>
            </motion.div>
          )}
          {picker === 'method' && (
            <motion.div key="method" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
              <div className="mt-2 divide-y divide-line overflow-hidden rounded-2xl bg-surface-2">
                {PAYMENT_METHODS.map((p) => (
                  <button key={p.id} onClick={() => { setMethod(p.id); setPicker(null); haptic(5) }} className="flex w-full items-center gap-3 px-3.5 py-3 text-start text-sm font-semibold active:bg-surface-3">
                    <span className="text-muted">{METHOD_ICON[p.id]}</span>
                    <span className="flex-1">{t(p.label)}</span>
                    {method === p.id && <Check className="size-4 text-aurora" />}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="relative mt-3">
          <PenLine className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <input
            className="field ps-9" placeholder={t('What was it? ({category})', { category: cats.meta(category).label })} value={title} dir="auto" {...focusProps}
            onChange={(e) => {
              setTitle(e.target.value)
              if (!categoryTouched) {
                const g = guessCategory(e.target.value)
                if (g !== 'other') setCategory(g)
              }
            }}
          />
        </div>

        {/* Spread a multi-night stay or rental evenly over several days. */}
        <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-surface-2 px-3 py-2.5 text-sm">
          <CalendarRange className="size-4 shrink-0 text-muted" />
          {spreadDays > 1 ? (
            <>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t('{n} days', { n: spreadDays })} · {relativeDayLabel(date, today)} → {relativeDayLabel(spreadUntil, today)}</span>
                {homeAmount > 0 && <span className="num block text-xs text-muted">{t('{amount}/day', { amount: formatMoney(homeAmount / spreadDays, home, { decimals: 0 }) })}</span>}
              </span>
              <label className="relative shrink-0 rounded-lg bg-surface px-2 py-1 text-xs font-semibold text-aurora">
                {t('Change')}
                <input type="date" min={addDays(date, 1)} value={spreadUntil} onChange={(e) => setSpreadUntil(e.target.value)} className="absolute inset-0 opacity-0" aria-label={t('Until')} />
              </label>
              <button onClick={() => setSpreadUntil('')} className="grid size-7 shrink-0 place-items-center rounded-full bg-surface text-muted" aria-label={t('Clear')}><X className="size-3.5" /></button>
            </>
          ) : (
            <label className="relative flex flex-1 items-center justify-between font-semibold">
              {t('Spread over several days')}
              <span className="text-xs font-semibold text-aurora">{t('Choose end date')}</span>
              <input type="date" min={addDays(date, 1)} value={spreadUntil || addDays(date, 1)} onChange={(e) => setSpreadUntil(e.target.value)} className="absolute inset-0 opacity-0" aria-label={t('Until')} />
            </label>
          )}
        </div>

        {/* Splitting stays available for trips with companions; every other extra option was removed to keep this screen simple. */}
        {trip.people.length > 1 && (
          <div className="mt-3 rounded-2xl bg-surface-2 px-3">
                  <Toggle checked={splitOn} onChange={setSplitOn} icon={<Users className="size-4" />} label={t('Split with companions')} hint={t('Equal, exact amounts or percentages')} />
                  {splitOn && (
                    <div className="mb-3 space-y-3 ps-12">
                      <div>
                        <div className="mb-1.5 text-xs font-semibold text-muted">{t('Paid by')}</div>
                        <div className="flex flex-wrap gap-1.5">
                          {trip.people.map((p) => (
                            <Pill key={p.id} active={split.paidBy === p.id} color={p.color} onClick={() => setSplit({ ...split, paidBy: p.id })}>{p.name}</Pill>
                          ))}
                        </div>
                      </div>
                      <Segmented id="split-mode" value={split.mode} onChange={setMode} options={[{ value: 'equal', label: t('Equally') }, { value: 'exact', label: t('Exact') }, { value: 'percent', label: '%' }]} />
                      <div className="space-y-1.5">
                        {trip.people.map((p) => {
                          const v = split.shares[p.id] ?? 0
                          const shareHome = shareSum > 0 && v > 0 ? (v / shareSum) * homeAmount : 0
                          return (
                            <div key={p.id} className="flex items-center gap-2">
                              {split.mode === 'equal' ? (
                                <button
                                  onClick={() => setSplit({ ...split, shares: { ...split.shares, [p.id]: v > 0 ? 0 : 1 } })}
                                  className={`grid size-6 place-items-center rounded-md border ${v > 0 ? 'border-transparent bg-aurora text-on-accent' : 'border-line-strong'}`}
                                  aria-label={p.name}
                                >
                                  {v > 0 && <Check className="size-3.5" />}
                                </button>
                              ) : (
                                <input
                                  type="number" inputMode="decimal" min={0} className="field num w-24 py-1.5" value={v || ''} placeholder="0" {...focusProps}
                                  onChange={(e) => setSplit({ ...split, shares: { ...split.shares, [p.id]: Math.max(0, parseFloat(e.target.value) || 0) } })}
                                />
                              )}
                              <span className="size-2 rounded-full" style={{ background: p.color }} />
                              <span className="flex-1 text-sm font-medium">{p.name}</span>
                              <span className="num text-xs text-muted">{formatMoney(shareHome, home, { decimals: shareHome < 100 ? 2 : 0 })}</span>
                            </div>
                          )
                        })}
                      </div>
                      {splitError && <div className="num text-xs font-semibold text-amber">{splitError}</div>}
                    </div>
                  )}
                </div>
        )}
      </div>

      <div className="safe-bottom border-t border-line bg-surface px-4 pt-3">
        <AnimatePresence initial={false}>
          {!textFocus && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden" dir="ltr">
              <div className="pb-2.5"><Keypad onKey={(k) => setExpr((x) => applyKey(x, k))} /></div>
            </motion.div>
          )}
        </AnimatePresence>
        <motion.button
          whileTap={{ scale: 0.97 }}
          disabled={!canSave}
          onClick={save}
          className="neon-glow flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-neon to-aurora text-base font-extrabold text-on-accent transition-opacity disabled:opacity-40"
        >
          <Check className="size-5" strokeWidth={2.6} />
          {existing ? t('Update') : t('Save')} {amount > 0 && <span className="num">· {formatMoney(amount, currency, { decimals: amount % 1 ? 2 : 0 })}</span>}
        </motion.button>
      </div>
    </>
  )
}
