'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, HandCoins, Plus, Trash2, Undo2, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ExpenseRow } from '@/components/ExpenseRow'
import { SectionTitle } from '@/components/ui'
import { useApp, useT } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import { uid } from '@/lib/ids'
import { computeBalances, expenseShares, isShared, simplifyDebts } from '@/lib/split'

const COLORS = ['#FF7AB8', '#5CB8FF', '#FFA94D', '#C77DFF', '#4ADE80', '#FF6B6B', '#3D9BFF']

export function PeersView() {
  const { trip, expenses, settlements, saveTrip, addSettlement, deleteSettlement, openSheet, showToast } = useApp()
  const t = useT()
  const [name, setName] = useState('')
  const home = trip.homeCurrency
  const nameOf = (id: string) => trip.people.find((p) => p.id === id)?.name ?? '?'
  const colorOf = (id: string) => trip.people.find((p) => p.id === id)?.color ?? '#94A3B8'

  const balances = useMemo(() => computeBalances(trip.people, expenses, settlements), [trip.people, expenses, settlements])
  const transfers = useMemo(() => simplifyDebts(balances), [balances])
  const shared = useMemo(() => expenses.filter(isShared), [expenses])
  const totals = useMemo(() => {
    const paid = new Map<string, number>()
    const share = new Map<string, number>()
    for (const e of shared) {
      paid.set(e.split!.paidBy, (paid.get(e.split!.paidBy) ?? 0) + e.homeAmount)
      for (const [p, v] of expenseShares(e)) share.set(p, (share.get(p) ?? 0) + v)
    }
    return { paid, share }
  }, [shared])

  const addPerson = async () => {
    const n = name.trim()
    if (!n) return
    await saveTrip({ people: [...trip.people, { id: uid('p'), name: n, color: COLORS[trip.people.length % COLORS.length] }] })
    setName('')
    showToast(t('{name} joined the trip', { name: n }), 'success')
  }

  const removePerson = async (id: string) => {
    const involved = shared.some((e) => e.split!.paidBy === id || (e.split!.shares[id] ?? 0) > 0) || settlements.some((s) => s.from === id || s.to === id)
    if (involved) return showToast(t('Settle and remove their shared expenses first'), 'error')
    await saveTrip({ people: trip.people.filter((p) => p.id !== id) })
  }

  const settle = async (from: string, to: string, amount: number) => {
    const id = uid('stl')
    await addSettlement({ id, from, to, amount, date: todayISO(), updatedAt: Date.now() })
    showToast(t('{from} paid {to} {amount}', { from: nameOf(from), to: nameOf(to), amount: formatMoney(amount, home) }), 'success', { label: t('Undo'), run: () => void deleteSettlement(id) })
  }

  return (
    <div>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
        {trip.people.map((p) => {
          const b = balances.get(p.id) ?? 0
          return (
            <motion.div key={p.id} layout className="card w-40 shrink-0 p-3.5">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-full text-sm font-bold text-on-accent" style={{ background: p.color }}>{p.name.slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{p.name}{p.id === trip.meId && <span className="text-muted"> ({t('you')})</span>}</div>
                  <div className="text-[11px] text-muted">{b > 0.5 ? t('gets back') : b < -0.5 ? t('owes') : t('settled')}</div>
                </div>
              </div>
              <div className={`num mt-3 text-xl font-extrabold ${b > 0.5 ? 'text-aurora' : b < -0.5 ? 'text-coral' : ''}`}>{formatMoney(b, home, { sign: true })}</div>
              <div className="num mt-1 text-[11px] text-muted">{t('paid {paid} · share {share}', { paid: formatMoney(totals.paid.get(p.id) ?? 0, home, { compact: true }), share: formatMoney(totals.share.get(p.id) ?? 0, home, { compact: true }) })}</div>
            </motion.div>
          )
        })}
      </div>

      <SectionTitle>{t('Who owes whom')}</SectionTitle>
      <div className="card divide-y divide-line">
        <AnimatePresence initial={false}>
          {transfers.map((x) => (
            <motion.div key={`${x.from}-${x.to}`} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 p-3.5">
              <span className="size-2.5 rounded-full" style={{ background: colorOf(x.from) }} />
              <div className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">{nameOf(x.from)}</span>
                <ArrowRight className="flip-rtl mx-1 inline size-3.5 text-muted" />
                <span className="font-semibold">{nameOf(x.to)}</span>
                <div className="num text-lg font-extrabold">{formatMoney(x.amount, home, { decimals: 0 })}</div>
              </div>
              <motion.button whileTap={{ scale: 0.94 }} onClick={() => settle(x.from, x.to, x.amount)} className="inline-flex items-center gap-1.5 neon-glow rounded-xl bg-gradient-to-r from-neon to-aurora px-3.5 py-2 text-sm font-extrabold text-on-accent">
                <HandCoins className="size-4" />{t('Settle up')}
              </motion.button>
            </motion.div>
          ))}
        </AnimatePresence>
        {transfers.length === 0 && <div className="p-6 text-center text-sm text-muted">🎉 {t('Everyone is square.')}</div>}
      </div>

      <SectionTitle>{t('Travel partners')}</SectionTitle>
      <div className="card p-3">
        <div className="flex flex-wrap gap-2">
          {trip.people.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pe-2 ps-1 text-sm font-semibold">
              <span className="size-5 rounded-full" style={{ background: p.color }} />
              {p.name}
              {p.id !== trip.meId && <button onClick={() => removePerson(p.id)} className="text-faint hover:text-coral" aria-label={t('Remove')}><Trash2 className="size-3.5" /></button>}
            </span>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <UserPlus className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <input className="field py-2 ps-9" placeholder={t('Add a companion')} value={name} dir="auto" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPerson()} />
          </div>
          <button onClick={addPerson} className="grid size-10 place-items-center rounded-xl bg-aurora text-on-accent" aria-label={t('Add')}><Plus className="size-4" /></button>
        </div>
      </div>

      {settlements.length > 0 && (
        <>
          <SectionTitle>{t('Settlements')}</SectionTitle>
          <div className="card divide-y divide-line">
            {settlements.map((s) => (
              <div key={s.id} className="flex items-center gap-3 p-3 text-sm">
                <HandCoins className="size-4 text-aurora" />
                <div className="flex-1">{t('{from} paid {to}', { from: nameOf(s.from), to: nameOf(s.to) })}<div className="text-xs text-muted">{formatDay(s.date)}</div></div>
                <span className="num font-semibold">{formatMoney(s.amount, home)}</span>
                <button onClick={() => deleteSettlement(s.id)} className="text-faint hover:text-coral" aria-label={t('Undo')}><Undo2 className="size-4" /></button>
              </div>
            ))}
          </div>
        </>
      )}

      <SectionTitle>{t('Shared expenses')}</SectionTitle>
      <div className="card p-1.5">
        {shared.slice(0, 40).map((e) => (
          <div key={e.id}>
            <ExpenseRow e={e} home={home} showDate onClick={() => openSheet({ expenseId: e.id })} />
            <div className="-mt-1.5 pb-1.5 ps-[3.75rem] text-[11px] text-muted">
              {t('paid by')} <span style={{ color: colorOf(e.split!.paidBy) }} className="font-semibold">{nameOf(e.split!.paidBy)}</span> · {Object.keys(e.split!.shares).filter((k) => e.split!.shares[k] > 0).map(nameOf).join(', ')}
            </div>
          </div>
        ))}
        {shared.length === 0 && <div className="p-6 text-center text-sm text-muted">{t('Turn on “Split with companions” when adding an expense.')}</div>}
      </div>
    </div>
  )
}
