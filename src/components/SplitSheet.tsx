'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Plus, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAppState, useT } from '@/lib/client/store'
import { formatMoney, roundMoney } from '@/lib/currencies'
import { newPerson } from '@/lib/people'
import type { ExpenseSplit, Person, SplitMode } from '@/lib/types'
import { Sheet } from './Sheet'
import { haptic, Segmented } from './ui'

function Avatar({ p, size = 'size-9' }: { p: Person; size?: string }) {
  return (
    <span className={`grid ${size} shrink-0 place-items-center rounded-full text-sm font-bold text-[#0b0d0e]`} style={{ background: p.color }}>
      {p.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

/** Who shares this expense: its own screen, opened from the "Split" chip at the top of the expense sheet. */
export function SplitSheet({
  open, onClose, split, setSplit, people, meId, amount, homeAmount, home, currency, decimals, error, onRemove,
}: {
  open: boolean
  onClose: () => void
  split: ExpenseSplit
  setSplit: (fn: (s: ExpenseSplit) => ExpenseSplit) => void
  people: Person[]
  meId: string
  amount: number
  homeAmount: number
  home: string
  currency: string
  decimals: number
  error: string | null
  onRemove: () => void
}) {
  const { saveTrip, showToast } = useAppState('saveTrip', 'showToast')
  const t = useT()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const alone = people.length < 2

  // The % option is gone: an older expense split by percentage opens as the same split in exact amounts.
  useEffect(() => {
    if (!open || split.mode !== 'percent') return
    setSplit((s) => {
      if (s.mode !== 'percent') return s
      const sum = Object.values(s.shares).reduce((a, b) => a + b, 0) || 1
      return { ...s, mode: 'exact', shares: Object.fromEntries(Object.entries(s.shares).map(([id, pct]) => [id, roundMoney((amount * pct) / sum, decimals)])) }
    })
  }, [open, split.mode, amount, decimals, setSplit])

  // Alone on the trip: show the name field right away, but don't pop the keyboard until it's tapped.
  useEffect(() => { if (open && alone) setAdding(true) }, [open, alone])
  // The keyboard opens only when "+ Add" was tapped.
  const focusOnOpen = useRef(false)
  useEffect(() => {
    if (adding && focusOnOpen.current) input.current?.focus()
    focusOnOpen.current = false
  }, [adding])

  // Membership = having an entry in shares (an Exact/% field may be 0 while it's being typed).
  const isIn = (s: ExpenseSplit, id: string) => id in s.shares
  const inIds = people.filter((p) => isIn(split, p.id)).map((p) => p.id)
  const shareSum = inIds.reduce((s, id) => s + (split.shares[id] ?? 0), 0)
  const shareOf = (id: string) => (shareSum > 0 ? ((split.shares[id] ?? 0) / shareSum) * homeAmount : 0)

  const toggle = (p: Person) => {
    haptic(6)
    setSplit((s) => {
      const ids = people.filter((x) => (x.id === p.id ? !isIn(s, x.id) : isIn(s, x.id))).map((x) => x.id)
      return { ...s, shares: spread(s.mode, ids) }
    })
  }

  /** Even shares for `ids` in the given mode (Exact / % are re-spread whenever the group changes). */
  function spread(mode: SplitMode, ids: string[]) {
    const n = Math.max(1, ids.length)
    const each = mode === 'equal' ? 1 : mode === 'percent' ? roundMoney(100 / n) : roundMoney(amount / n, decimals)
    return Object.fromEntries(ids.map((id) => [id, each]))
  }

  const setMode = (mode: SplitMode) => setSplit((s) => {
    const ids = people.filter((x) => isIn(s, x.id)).map((x) => x.id)
    return { ...s, mode, shares: spread(mode, ids.length ? ids : people.map((x) => x.id)) }
  })

  const add = async () => {
    const n = name.trim()
    if (!n) return
    const person = newPerson(n, people)
    if (!person) return showToast(t('{name} is already on the trip', { name: n }), 'error')
    await saveTrip({ people: [...people, person] })
    setSplit((s) => {
      const ids = [...people.filter((x) => isIn(s, x.id)).map((x) => x.id), person.id]
      return { ...s, shares: s.mode === 'equal' ? { ...s.shares, [person.id]: 1 } : spread(s.mode, ids) }
    })
    setName('')
    setAdding(false)
    haptic(10)
  }

  const payer = people.find((p) => p.id === split.paidBy) ?? people.find((p) => p.id === meId)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={<span className="flex items-center gap-2"><Users className="size-5 text-aurora" />{t('Split')}</span>}
      footer={
        <div className="space-y-2">
          <button onClick={onClose} disabled={!!error} className="w-full rounded-2xl bg-aurora py-3.5 font-bold text-on-accent disabled:opacity-40">{t('Done')}</button>
          <button onClick={onRemove} className="w-full py-1 text-sm font-semibold text-muted">{t('Don’t split this expense')}</button>
        </div>
      }
    >
      <div className="space-y-5 pb-2">
        {/* Who's in */}
        <section>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('Who’s in')}</div>
          {alone && !name && (
            <p className="mb-3 text-sm text-muted">{t('Add the people you travel with. They don’t need the app.')}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {people.map((p) => {
              const on = isIn(split, p.id)
              return (
                <button
                  key={p.id} onClick={() => toggle(p)} aria-pressed={on}
                  className={`relative inline-flex items-center gap-2 rounded-full py-1 pe-3.5 ps-1 text-sm font-semibold transition-colors ${on ? 'bg-surface-2 ring-2 ring-aurora' : 'bg-surface-2/60 text-muted'}`}
                >
                  <span className={on ? '' : 'opacity-40 grayscale'}><Avatar p={p} size="size-8" /></span>
                  {p.id === meId ? t('You') : p.name}
                  {on && <span className="absolute -end-1 -top-1 grid size-4.5 place-items-center rounded-full bg-aurora text-on-accent"><Check className="size-3" strokeWidth={3} /></span>}
                </button>
              )
            })}
            {!adding && (
              <button onClick={() => { focusOnOpen.current = true; setAdding(true) }} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3.5 py-2 text-sm font-semibold text-aurora">
                <Plus className="size-4" />{t('Add')}
              </button>
            )}
          </div>
          <AnimatePresence initial={false}>
            {adding && (
              <motion.form
                initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden" onSubmit={(e) => { e.preventDefault(); void add() }}
              >
                <div className="mt-3 flex gap-2">
                  <input
                    ref={input} className="field flex-1" placeholder={t('Name, e.g. Noa')} value={name} dir="auto" maxLength={40}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <button type="submit" disabled={!name.trim()} className="shrink-0 rounded-xl bg-aurora px-4 text-sm font-bold text-on-accent disabled:opacity-40">{t('Add')}</button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </section>

        {!alone && (
          <>
            {/* Paid by */}
            <section>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('Paid by')}</div>
              <label className="relative flex items-center gap-3 rounded-2xl bg-surface-2 p-2.5 pe-4">
                {payer && <Avatar p={payer} />}
                <span className="flex-1 font-semibold">{payer ? (payer.id === meId ? t('You') : payer.name) : '—'}</span>
                <ChevronDown className="size-4 text-muted" />
                <select
                  className="absolute inset-0 opacity-0" value={split.paidBy} aria-label={t('Paid by')}
                  onChange={(e) => setSplit((s) => ({ ...s, paidBy: e.target.value }))}
                >
                  {people.map((p) => <option key={p.id} value={p.id}>{p.id === meId ? t('You') : p.name}</option>)}
                </select>
              </label>
            </section>

            {/* How */}
            <section>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t('How')}</div>
              <Segmented id="split-sheet-mode" value={split.mode} onChange={setMode} options={[{ value: 'equal', label: t('Equally') }, { value: 'exact', label: t('Exact') }]} />
              <div className="mt-3 divide-y divide-line rounded-2xl bg-surface-2">
                {people.filter((p) => inIds.includes(p.id)).map((p) => (
                  <div key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                    <Avatar p={p} size="size-7" />
                    <span className="flex-1 truncate text-sm font-medium">{p.id === meId ? t('You') : p.name}</span>
                    {split.mode !== 'equal' && (
                      <input
                        type="number" inputMode="decimal" min={0} className="field num w-24 py-1.5 text-end"
                        value={split.shares[p.id] || ''} placeholder="0"
                        onChange={(e) => { const v = Math.max(0, parseFloat(e.target.value) || 0); setSplit((s) => ({ ...s, shares: { ...s.shares, [p.id]: v } })) }}
                        aria-label={p.name}
                      />
                    )}
                    {split.mode === 'percent' && <span className="text-sm text-muted">%</span>}
                    <span className="num w-20 text-end text-sm font-semibold">{formatMoney(shareOf(p.id), home, { decimals: shareOf(p.id) < 100 ? 2 : 0 })}</span>
                  </div>
                ))}
                {inIds.length === 0 && <div className="px-3 py-3 text-sm text-muted">{t('Pick at least one person')}</div>}
              </div>
              {error && <div className="num mt-2 text-xs font-semibold text-amber">{error}</div>}
              {split.mode === 'exact' && <div className="mt-1 text-[11px] text-muted">{t('Amounts in {currency}', { currency })}</div>}
            </section>
          </>
        )}
      </div>
    </Sheet>
  )
}
