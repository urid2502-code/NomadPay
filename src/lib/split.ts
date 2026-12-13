import type { Expense, Person, Settlement } from './types'

/** Each participant's share of an expense, in home currency. */
export function expenseShares(e: Expense): Map<string, number> {
  const out = new Map<string, number>()
  if (!e.split) return out
  const entries = Object.entries(e.split.shares).filter(([, v]) => v > 0)
  const total = entries.reduce((s, [, v]) => s + v, 0)
  if (!total) return out
  for (const [person, v] of entries) {
    // exact amounts and percentages are normalised so shares always add up to the expense total
    out.set(person, (v / total) * e.homeAmount)
  }
  return out
}

export function isShared(e: Expense) {
  return !!e.split && Object.values(e.split.shares).filter((v) => v > 0).length > 1
}

/** True when a shared expense was paid by or is split with `personId`. */
export function involves(e: Expense, personId: string) {
  return isShared(e) && (e.split!.paidBy === personId || (e.split!.shares[personId] ?? 0) > 0)
}

/**
 * One person's balance with each other person, using only the expenses and settlements that involve them
 * (what a friend who joined by link can see). Positive = that person owes `me`.
 */
export function pairwiseBalances(me: string, expenses: Expense[], settlements: Settlement[]) {
  const out = new Map<string, number>()
  const add = (p: string, v: number) => out.set(p, (out.get(p) ?? 0) + v)
  for (const e of expenses) {
    if (e.deleted || !involves(e, me)) continue
    const shares = expenseShares(e)
    if (e.split!.paidBy === me) {
      for (const [p, s] of shares) if (p !== me) add(p, s)
    } else {
      add(e.split!.paidBy, -(shares.get(me) ?? 0))
    }
  }
  for (const s of settlements) {
    if (s.deleted) continue
    if (s.from === me) add(s.to, s.amount)
    else if (s.to === me) add(s.from, -s.amount)
  }
  return out
}

/** Positive = is owed money, negative = owes money. */
export function computeBalances(people: Person[], expenses: Expense[], settlements: Settlement[]) {
  const net = new Map<string, number>(people.map((p) => [p.id, 0]))
  for (const e of expenses) {
    if (e.deleted || !isShared(e)) continue
    const shares = expenseShares(e)
    net.set(e.split!.paidBy, (net.get(e.split!.paidBy) ?? 0) + e.homeAmount)
    for (const [p, s] of shares) net.set(p, (net.get(p) ?? 0) - s)
  }
  for (const s of settlements) {
    if (s.deleted) continue
    net.set(s.from, (net.get(s.from) ?? 0) + s.amount)
    net.set(s.to, (net.get(s.to) ?? 0) - s.amount)
  }
  return net
}

export interface Transfer {
  from: string
  to: string
  amount: number
}

/** Greedy debt simplification: minimal-ish set of transfers that settles everyone. */
export function simplifyDebts(net: Map<string, number>): Transfer[] {
  const debtors = [...net].filter(([, v]) => v < -0.5).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v)
  const creditors = [...net].filter(([, v]) => v > 0.5).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v)
  const out: Transfer[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v)
    out.push({ from: debtors[i].id, to: creditors[j].id, amount: Math.round(amount * 100) / 100 })
    debtors[i].v -= amount
    creditors[j].v -= amount
    if (debtors[i].v < 0.5) i++
    if (creditors[j].v < 0.5) j++
  }
  return out
}
