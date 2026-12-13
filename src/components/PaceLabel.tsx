'use client'

import { useCurrency } from '@/lib/client/useCurrency'
import { useT } from '@/lib/client/store'
import type { BudgetSummary } from '@/lib/budget'
import { formatDay } from '@/lib/dates'

/** "Under budget by ₪12/day" · "On track" · "Warning: +₪8/day" */
export function usePaceLabel() {
  const t = useT()
  const money = useCurrency()
  return (s: BudgetSummary) => {
    if (s.phase === 'upcoming') return { text: t('Starts {date}', { date: formatDay(s.startDate) }), tone: 'idle' as const }
    // Nothing to compare yet (no budget or no days elapsed): no label at all.
    if (s.elapsedDays === 0 || s.dailyTarget <= 0) return { text: '', tone: 'idle' as const }
    const delta = s.paceDelta
    if (Math.abs(delta) <= s.dailyTarget * 0.05) return { text: t('On track'), tone: 'caution' as const }
    if (delta < 0) return { text: t('Under budget by {amount}/day', { amount: money(-delta, { decimals: 0 }) }), tone: 'good' as const }
    return { text: t('Warning: +{amount}/day', { amount: money(delta, { decimals: 0 }) }), tone: 'over' as const }
  }
}
