'use client'

import { useMemo } from 'react'
import { allCategories, categoryMeta, type CategoryMeta } from '../categories'
import type { CategoryId, CustomCategory } from '../types'
import { useApp, useT } from './store'

const NO_CUSTOM: CustomCategory[] = []
const NO_ORDER: string[] = []

/** Categories in the user's own order; ones they never placed (new or custom) keep their default place after. */
export function orderCategories<T extends { id: string }>(list: T[], order: string[]): T[] {
  if (!order.length) return list
  const rank = new Map(order.map((id, i) => [id, i]))
  return list
    .map((c, i) => ({ c, k: rank.get(c.id) ?? order.length + i }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.c)
}

/** Category list/lookup including the trip's custom categories, with translated labels. */
export function useCategories() {
  const custom = useApp((s) => s.trip.customCategories ?? NO_CUSTOM)
  const order = useApp((s) => s.trip.categoryOrder ?? NO_ORDER)
  const t = useT()
  return useMemo(() => {
    const tr = (m: CategoryMeta): CategoryMeta => (m.custom ? m : { ...m, label: t(m.label) })
    return {
      list: orderCategories(allCategories(custom), order).map(tr),
      meta: (id: CategoryId) => tr(categoryMeta(id, custom)),
    }
  }, [custom, order, t])
}
