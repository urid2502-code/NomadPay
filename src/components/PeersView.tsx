'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Check, HandCoins, Plus, Share2, Trash2, Undo2, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ExpenseRow } from '@/components/ExpenseRow'
import { GroupCard } from '@/components/GroupCard'
import { SectionTitle } from '@/components/ui'
import { useAppState, useT } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { formatDay, todayISO } from '@/lib/dates'
import { uid } from '@/lib/ids'
import { newPerson } from '@/lib/people'
import { computeBalances, expenseShares, isShared, simplifyDebts } from '@/lib/split'

export function PeersView() {
  const { trip, expenses, settlements, groups, sync, saveTrip, addSettlement, deleteSettlement, openSheet, showToast, createInviteLink, loadGroups, signIn } = useAppState('trip', 'expenses', 'settlements', 'groups', 'sync', 'saveTrip', 'addSettlement', 'deleteSettlement', 'openSheet', 'showToast', 'createInviteLink', 'loadGroups', 'signIn')
  const t = useT()
  const [inviting, setInviting] = useState(false)
  const [newName, setNewName] = useState('')
  const home = trip.homeCurrency
  const nameOf = (id: string) => trip.people.find((p) => p.id === id)?.name ?? '?'
  const colorOf = (id: string) => trip.people.find((p) => p.id === id)?.color ?? '#94A3B8'

  useEffect(() => { void loadGroups() }, [loadGroups])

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

  /** With a person: a personal link that opens with their name already picked. */
  const invite = async (person?: { id: string; name: string }) => {
    setInviting(true)
    const link = await createInviteLink(person?.id)
    setInviting(false)
    if (!link) return
    const text = person
      ? t('Hi {person}! Join “{name}” on NomadPay to split our expenses', { person: person.name, name: trip.name })
      : t('Join “{name}” on NomadPay to split our expenses', { name: trip.name })
    try {
      if (navigator.share) {
        await navigator.share({ title: 'NomadPay', text, url: link })
        return
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
    }
    await navigator.clipboard.writeText(`${text}\n${link}`)
    showToast(t('Invite link copied – send it on WhatsApp'), 'success')
  }

  const removePerson = async (id: string) => {
    const involved = shared.some((e) => e.split!.paidBy === id || (e.split!.shares[id] ?? 0) > 0) || settlements.some((s) => s.from === id || s.to === id)
    if (involved) return showToast(t('Settle and remove their shared expenses first'), 'error')
    await saveTrip({ people: trip.people.filter((p) => p.id !== id) })
  }

  /** A companion by name only: splits work right away, and they can claim this name if they join by link later. */
  const addPerson = async () => {
    const name = newName.trim()
    if (!name) return
    const person = newPerson(name, trip.people)
    if (!person) return showToast(t('{name} is already on the trip', { name }), 'error')
    await saveTrip({ people: [...trip.people, person] })
    setNewName('')
    showToast(t('{name} added', { name }), 'success')
  }

  /** Settle up asks first: "Did you transfer ₪100 to Noa?" — nothing is recorded until it's confirmed. */
  const [confirmPay, setConfirmPay] = useState<{ from: string; to: string; amount: number } | null>(null)
  const payQuestion = (x: { from: string; to: string; amount: number }) => {
    const amount = formatMoney(x.amount, home, { decimals: 0 })
    if (x.from === trip.meId) return t('Did you transfer {amount} to {name}?', { amount, name: nameOf(x.to) })
    if (x.to === trip.meId) return t('Did {name} transfer you {amount}?', { amount, name: nameOf(x.from) })
    return t('Did {from} transfer {amount} to {to}?', { amount, from: nameOf(x.from), to: nameOf(x.to) })
  }

  const settle = async (from: string, to: string, amount: number) => {
    const id = uid('stl')
    await addSettlement({ id, from, to, amount, date: todayISO(), updatedAt: Date.now() })
    showToast(t('{from} paid {to} {amount}', { from: nameOf(from), to: nameOf(to), amount: formatMoney(amount, home) }), 'success', { label: t('Undo'), run: () => void deleteSettlement(id) })
  }

  return (
    <div>
      <div className="card flex items-center gap-3 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-neon/25 to-sky/15 text-neon"><UserPlus className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="font-bold">{t('Invite friends')}</div>
          <div className="text-xs text-muted">{t('Send a link – they join with Google and see only what you share')}</div>
        </div>
        {sync.user
          ? <button disabled={inviting} onClick={() => void invite()} className="inline-flex items-center gap-1.5 rounded-xl bg-aurora px-3.5 py-2 text-sm font-bold text-on-accent disabled:opacity-50"><Share2 className="size-4" />{t('Share link')}</button>
          : <button onClick={() => void signIn()} className="rounded-xl bg-surface-2 px-3.5 py-2 text-sm font-bold">{t('Sign in')}</button>}
      </div>

      <SectionTitle>{t('Travel partners')}</SectionTitle>
      <div className="card p-3">
        {trip.people.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {trip.people.map((p) => (
              <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pe-2 ps-1 text-sm font-semibold">
                <span className="size-5 rounded-full" style={{ background: p.color }} />
                {p.name}{p.id === trip.meId && <span className="text-muted">({t('you')})</span>}
                {p.userId && p.id !== trip.meId && <span className="inline-flex items-center gap-0.5 rounded-full bg-aurora/15 px-1.5 text-[10px] font-bold text-aurora"><Check className="size-3" />{t('joined')}</span>}
                {p.id !== trip.meId && !p.userId && sync.user && <button disabled={inviting} onClick={() => void invite(p)} className="text-aurora disabled:opacity-40" aria-label={t('Send {name} their invite link', { name: p.name })}><Share2 className="size-3.5" /></button>}
                {p.id !== trip.meId && !p.userId && <button onClick={() => removePerson(p.id)} className="text-faint hover:text-coral" aria-label={t('Remove {name}', { name: p.name })}><Trash2 className="size-3.5" /></button>}
              </span>
            ))}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); void addPerson() }} className="flex gap-2">
          <input className="field flex-1 py-2.5" placeholder={t('Add a person by name')} value={newName} dir="auto" maxLength={40} onChange={(e) => setNewName(e.target.value)} />
          <button type="submit" disabled={!newName.trim()} className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-aurora px-3.5 text-sm font-bold text-on-accent disabled:opacity-40"><Plus className="size-4" />{t('Add')}</button>
        </form>
        <div className="mt-2 text-[11px] text-muted">{t('No app needed to split with them. If they join with your link later, they pick their name and see what you shared.')}{sync.user && ' ' + t('Tap the share icon next to a name to send them a link with their name already picked.')}</div>
      </div>

      {groups.length > 0 && (
        <>
          <SectionTitle>{t('Groups you joined')}</SectionTitle>
          <div className="space-y-3">{groups.map((g) => <GroupCard key={g.space} g={g} />)}</div>
        </>
      )}

      {trip.people.length > 1 && <SectionTitle>{t('Your trip')}</SectionTitle>}
      {trip.people.length > 1 && (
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
      )}

      {trip.people.length > 1 && (<>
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
              <motion.button whileTap={{ scale: 0.94 }} onClick={() => setConfirmPay(x)} className="inline-flex items-center gap-1.5 neon-glow rounded-xl bg-gradient-to-r from-neon to-aurora px-3.5 py-2 text-sm font-extrabold text-on-accent">
                <HandCoins className="size-4" />{t('Settle up')}
              </motion.button>
            </motion.div>
          ))}
        </AnimatePresence>
        {transfers.length === 0 && <div className="p-6 text-center text-sm text-muted">🎉 {t('Everyone is square.')}</div>}
      </div>
      <ConfirmDialog
        open={!!confirmPay}
        tone="accent"
        icon={<HandCoins className="size-6" />}
        title={confirmPay ? payQuestion(confirmPay) : ''}
        message={t('This marks it as paid in NomadPay. No money is moved.')}
        confirmLabel={t('Yes, paid')}
        cancelLabel={t('Not yet')}
        onCancel={() => setConfirmPay(null)}
        onConfirm={() => { const x = confirmPay; setConfirmPay(null); if (x) void settle(x.from, x.to, x.amount) }}
      />

      </>)}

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

      {trip.people.length > 1 && (<>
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
        {shared.length === 0 && <div className="p-6 text-center text-sm text-muted">{t('Tap “Split” at the top when adding an expense.')}</div>}
      </div>
      </>)}

      {trip.people.length <= 1 && groups.length === 0 && (
        <div className="card mt-4 p-6 text-center text-sm text-muted">{t('Add the people you travel with above, then tap “Split” at the top when adding an expense.')}</div>
      )}
    </div>
  )
}
