'use client'

import { HandCoins, LogOut, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { guessCategory } from '@/lib/categories'
import { useAppState, useT, type Group } from '@/lib/client/store'
import { CURRENCIES, formatMoney, rateToHome, roundMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import { uid } from '@/lib/ids'
import { expenseShares, pairwiseBalances } from '@/lib/split'
import type { Expense, Settlement, SyncRecord } from '@/lib/types'
import { Sheet } from './Sheet'

const rec = (kind: 'expense' | 'settlement', data: Expense | Settlement, deleted = false): SyncRecord => ({
  id: data.id, kind, updatedAt: data.updatedAt, deleted: deleted || undefined, data,
})

/** A trip someone else invited us to: our balance with each person and the expenses we share. */
export function GroupCard({ g }: { g: Group }) {
  const { groupWrite, leaveGroup, showToast } = useAppState('groupWrite', 'leaveGroup', 'showToast')
  const t = useT()
  const [adding, setAdding] = useState(false)
  const home = g.homeCurrency
  const person = (id: string) => g.people.find((p) => p.id === id)
  const balances = useMemo(() => [...pairwiseBalances(g.meId, g.expenses, g.settlements)].filter(([, v]) => Math.abs(v) >= 0.5), [g])
  const expenses = useMemo(() => [...g.expenses].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), [g.expenses])
  const owner = person(g.ownerId)?.name ?? ''

  const settle = async (other: string, amount: number) => {
    // amount > 0: they owe us, so they paid us; otherwise we paid them.
    const s: Settlement = amount > 0
      ? { id: uid('stl'), from: other, to: g.meId, amount: roundMoney(amount), date: todayISO(), updatedAt: Date.now() }
      : { id: uid('stl'), from: g.meId, to: other, amount: roundMoney(-amount), date: todayISO(), updatedAt: Date.now() }
    if (await groupWrite(g.space, [rec('settlement', s)])) showToast(t('Settled with {name}', { name: person(other)?.name ?? '' }), 'success')
  }

  const remove = async (e: Expense) => {
    if (!confirm(t('Delete “{title}”?', { title: e.title }))) return
    const now = Date.now()
    await groupWrite(g.space, [rec('expense', { ...e, deleted: true, updatedAt: now }, true)])
  }

  const leave = async () => {
    if (confirm(t('Leave “{name}”? You can join again with the invite link.', { name: g.tripName }))) await leaveGroup(g.space)
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold" dir="auto">{g.tripName}</div>
          <div className="truncate text-xs text-muted">{t('Invited by {name}', { name: owner })} · {g.people.length} {t('people')}</div>
        </div>
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1 rounded-xl bg-aurora px-3 py-2 text-xs font-bold text-on-accent"><Plus className="size-3.5" />{t('Expense')}</button>
      </div>

      <div className="divide-y divide-line border-t border-line">
        {balances.map(([id, v]) => (
          <div key={id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <span className="size-2.5 rounded-full" style={{ background: person(id)?.color }} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{v > 0 ? t('{name} owes you', { name: person(id)?.name ?? '?' }) : t('You owe {name}', { name: person(id)?.name ?? '?' })}</div>
              <div className={`num text-lg font-extrabold ${v > 0 ? 'text-aurora' : 'text-coral'}`}>{formatMoney(Math.abs(v), home)}</div>
            </div>
            <button onClick={() => settle(id, v)} className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 px-3 py-2 text-xs font-bold"><HandCoins className="size-3.5" />{t('Settle up')}</button>
          </div>
        ))}
        {balances.length === 0 && <div className="px-4 py-4 text-center text-sm text-muted">🎉 {t('You’re all square.')}</div>}
      </div>

      {expenses.length > 0 && (
        <div className="border-t border-line p-1.5">
          {expenses.slice(0, 30).map((e) => {
            const mine = expenseShares(e).get(g.meId) ?? 0
            return (
              <div key={e.id} className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold" dir="auto">{e.title}</div>
                  <div className="truncate text-[11px] text-muted">{formatDay(e.date)} · {t('paid by')} {e.split!.paidBy === g.meId ? t('you') : person(e.split!.paidBy)?.name}</div>
                </div>
                <div className="text-end">
                  <div className="num font-semibold">{formatMoney(e.homeAmount, home)}</div>
                  <div className="num text-[11px] text-muted">{t('your share {amount}', { amount: formatMoney(mine, home) })}</div>
                </div>
                {e.split!.paidBy === g.meId && <button onClick={() => remove(e)} className="text-faint hover:text-coral" aria-label={t('Delete')}><Trash2 className="size-4" /></button>}
              </div>
            )
          })}
        </div>
      )}

      <button onClick={leave} className="flex w-full items-center justify-center gap-1.5 border-t border-line py-2.5 text-xs font-semibold text-muted hover:text-coral"><LogOut className="size-3.5" />{t('Leave group')}</button>
      <GroupExpenseSheet g={g} open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

function GroupExpenseSheet({ g, open, onClose }: { g: Group; open: boolean; onClose: () => void }) {
  const { rates, groupWrite, showToast } = useAppState('rates', 'groupWrite', 'showToast')
  const t = useT()
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<string>(g.homeCurrency)
  const [paidBy, setPaidBy] = useState(g.meId)
  const [among, setAmong] = useState<string[]>(() => g.people.map((p) => p.id))
  const [busy, setBusy] = useState(false)
  const value = parseFloat(amount.replace(',', '.'))
  const valid = !!title.trim() && value > 0 && among.length >= 2 && (paidBy === g.meId || among.includes(g.meId))

  const toggle = (id: string) => setAmong((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]))

  const save = async () => {
    if (!valid) return
    setBusy(true)
    const { rate, source } = rateToHome(currency, g.homeCurrency, rates, {})
    const now = Date.now()
    const e: Expense = {
      id: uid('exp'), title: title.trim(), amount: value, currency, homeAmount: roundMoney(value * rate), rate,
      rateSource: source === 'manual' ? 'manual' : source, date: todayISO(), destinationId: null, category: guessCategory(title),
      paymentMethod: 'cash', source: 'manual', tags: [], excludeFromBudget: false,
      split: { paidBy, mode: 'equal', shares: Object.fromEntries(among.map((id) => [id, 1])) },
      createdAt: now, updatedAt: now,
    }
    const ok = await groupWrite(g.space, [rec('expense', e)])
    setBusy(false)
    if (!ok) return
    showToast(t('Shared expense added'), 'success')
    setTitle('')
    setAmount('')
    onClose()
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('Add shared expense')}>
      <div className="space-y-4">
        <input className="field" placeholder={t('What was it? e.g. Dinner, Taxi')} value={title} dir="auto" onChange={(e) => setTitle(e.target.value)} />
        <div className="flex gap-2">
          <input className="field num flex-1 text-lg font-bold" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <select className="field w-28" value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label={t('Currency')}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.symbol} {c.code}</option>)}
          </select>
        </div>
        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{t('Paid by')}</div>
          <div className="flex flex-wrap gap-2">
            {g.people.map((p) => (
              <button key={p.id} onClick={() => setPaidBy(p.id)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${paidBy === p.id ? 'text-on-accent' : 'bg-surface-2'}`} style={paidBy === p.id ? { background: p.color } : undefined}>
                {p.id === g.meId ? t('you') : p.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{t('Split equally between')}</div>
          <div className="flex flex-wrap gap-2">
            {g.people.map((p) => (
              <button key={p.id} onClick={() => toggle(p.id)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${among.includes(p.id) ? 'text-on-accent' : 'bg-surface-2 text-muted'}`} style={among.includes(p.id) ? { background: p.color } : undefined}>
                {p.id === g.meId ? t('you') : p.name}
              </button>
            ))}
          </div>
          {value > 0 && among.length > 0 && <div className="num mt-2 text-xs text-muted">{t('{amount} each', { amount: formatMoney(value / among.length, currency) })}</div>}
        </div>
        <button disabled={!valid || busy} onClick={save} className="neon-glow w-full rounded-2xl bg-gradient-to-r from-neon to-aurora py-3.5 font-extrabold text-on-accent disabled:opacity-40">
          {busy ? t('Saving…') : t('Add shared expense')}
        </button>
      </div>
    </Sheet>
  )
}
