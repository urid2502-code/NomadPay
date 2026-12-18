import type { CategoryId } from '@/lib/types'

/** "Saved" moment: where the ✓ was tapped and what to fly from there to the expense's place. */
export interface SavedFx {
  id: string
  category: CategoryId
  amountText: string
  from: { x: number; y: number }
}

export const SAVED_EVENT = 'np-saved'

export function emitSaved(fx: SavedFx) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<SavedFx>(SAVED_EVENT, { detail: fx }))
}
