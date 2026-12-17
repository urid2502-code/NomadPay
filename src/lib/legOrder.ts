import type { Destination } from './types'

/**
 * Display order of the destinations: the user's own order once they have dragged the list,
 * otherwise by date (newest leg first, or oldest first for the carousel).
 */
export function orderedLegs(ds: Destination[], fallback: 'newest' | 'oldest' = 'newest'): Destination[] {
  const byDate = (a: Destination, b: Destination) =>
    fallback === 'newest'
      ? b.startDate.localeCompare(a.startDate) || b.endDate.localeCompare(a.endDate)
      : a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate)
  if (!ds.some((d) => d.order !== undefined)) return [...ds].sort(byDate)
  // New legs (no order yet) go to the top, the rest follow the saved order.
  return [...ds].sort((a, b) => (a.order ?? -Infinity) - (b.order ?? -Infinity) || byDate(a, b))
}
