'use client'

import { useMemo } from 'react'
import { allCategories, categoryMeta, type CategoryMeta } from '../categories'
import type { CategoryId, CustomCategory } from '../types'
import { useApp, useT } from './store'

const NO_CUSTOM: CustomCategory[] = []

/** Category list/lookup including the trip's custom categories, with translated labels. */
export function useCategories() {
  const custom = useApp((s) => s.trip.customCategories ?? NO_CUSTOM)
  const t = useT()
  return useMemo(() => {
    const tr = (m: CategoryMeta): CategoryMeta => (m.custom ? m : { ...m, label: t(m.label) })
    return {
      list: allCategories(custom).map(tr),
      meta: (id: CategoryId) => tr(categoryMeta(id, custom)),
    }
  }, [custom, t])
}
