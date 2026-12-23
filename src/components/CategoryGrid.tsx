'use client'

import { motion } from 'framer-motion'
import { Check, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CategoryMeta } from '@/lib/categories'
import { useT } from '@/lib/client/store'
import { CategoryTile } from './CategoryIcon'
import { haptic } from './ui'

/**
 * The category picker. Long-press a category to arrange the grid, like apps on the home screen: the tiles wiggle and
 * the one under your finger follows it from slot to slot (no need to lift first). Dropping saves the order.
 */
export function CategoryGrid({ list, selected, open, onPick, onReorder, onAdd }: {
  list: CategoryMeta[]
  selected: string
  open: boolean
  onPick: (id: string) => void
  onReorder: (ids: string[]) => void
  /** The last tile: opens the pop-up to add a category. */
  onAdd?: () => void
}) {
  const t = useT()
  const [arranging, setArranging] = useState(false)
  const [draft, setDraft] = useState<string[] | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const held = useRef(false)
  const dragging = useRef<string | null>(null)

  const byId = new Map(list.map((c) => [c.id, c]))
  const ids = draft ? [...draft.filter((id) => byId.has(id)), ...list.filter((c) => !draft.includes(c.id)).map((c) => c.id)] : list.map((c) => c.id)
  const idsRef = useRef(ids)
  idsRef.current = ids

  // Closing the picker ends arranging.
  useEffect(() => { if (!open) { setArranging(false); setDraft(null) } }, [open])
  // While a tile is held, the finger moves the tile, not the sheet.
  useEffect(() => {
    const el = grid.current
    if (!el) return
    const stop = (e: TouchEvent) => { if (dragging.current) e.preventDefault() }
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const startDrag = (id: string, el: HTMLElement, pointerId: number) => {
    dragging.current = id
    setDragId(id)
    try { el.setPointerCapture(pointerId) } catch { /* the pointer may already be gone */ }
  }
  /** Move the held tile into the slot nearest the finger. */
  const follow = (x: number, y: number) => {
    const id = dragging.current
    if (!id || !grid.current) return
    let best: string | null = null
    let bestD = Infinity
    for (const el of grid.current.querySelectorAll<HTMLElement>('[data-cat]')) {
      const r = el.getBoundingClientRect()
      const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y)
      if (d < bestD) { bestD = d; best = el.dataset.cat ?? null }
    }
    if (!best || best === id) return
    const cur = idsRef.current
    const from = cur.indexOf(id)
    const to = cur.indexOf(best)
    if (from < 0 || to < 0) return
    const next = [...cur]
    next.splice(from, 1)
    next.splice(to, 0, id)
    setDraft(next)
    haptic(4)
  }
  const end = () => {
    window.clearTimeout(timer.current)
    origin.current = null
    if (!dragging.current) return
    dragging.current = null
    setDragId(null)
    if (draft) onReorder(idsRef.current)
  }

  return (
    <div className="pt-3">
      {arranging && (
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-semibold text-muted">{t('Drag to arrange')}</span>
          <button onClick={() => { setArranging(false); haptic(5) }} className="inline-flex items-center gap-1 rounded-full bg-aurora px-3 py-1 text-xs font-bold text-on-accent">
            <Check className="size-3.5" />{t('Done')}
          </button>
        </div>
      )}
      <div ref={grid} className="grid grid-cols-4 gap-1.5">
        {ids.map((id) => {
          const c = byId.get(id)!
          const on = selected === id
          const lifted = dragId === id
          return (
            <motion.button
              key={id}
              layout
              data-cat={id}
              onPointerDown={(e) => {
                held.current = false
                const el = e.currentTarget
                const pid = e.pointerId
                if (arranging) { startDrag(id, el, pid); return }
                origin.current = { x: e.clientX, y: e.clientY }
                timer.current = window.setTimeout(() => {
                  held.current = true
                  setArranging(true)
                  haptic(12)
                  startDrag(id, el, pid)
                }, 450)
              }}
              onPointerMove={(e) => {
                if (dragging.current) { follow(e.clientX, e.clientY); return }
                if (origin.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 8) {
                  window.clearTimeout(timer.current)
                  origin.current = null
                }
              }}
              onPointerUp={end}
              onPointerCancel={end}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (held.current || arranging) { held.current = false; return }
                onPick(id)
              }}
              animate={{ rotate: arranging && !lifted ? [-1.6, 1.6] : 0, scale: lifted ? 1.1 : 1 }}
              transition={{
                layout: { type: 'spring', stiffness: 520, damping: 38 },
                rotate: arranging && !lifted ? { repeat: Infinity, repeatType: 'mirror', duration: 0.14, ease: 'easeInOut' } : { duration: 0.12 },
                scale: { type: 'spring', stiffness: 600, damping: 30 },
              }}
              style={{ zIndex: lifted ? 10 : 0, ...(on ? { background: `${c.color}22`, ['--tw-ring-color' as string]: c.color } : {}) }}
              className={`relative flex select-none flex-col items-center gap-1 rounded-2xl px-1 py-2.5 [-webkit-touch-callout:none] ${arranging ? 'touch-none' : ''} ${on ? 'ring-2 ring-inset' : 'bg-surface-2 active:bg-surface-3'} ${lifted ? 'shadow-[0_10px_28px_rgba(0,0,0,0.45)]' : ''}`}
            >
              <CategoryTile color={c.color} glyph={c.glyph} className="size-9 rounded-xl" glyphClass="size-[18px]" />
              <span className="line-clamp-2 w-full hyphens-auto break-words text-center text-[10.5px] font-semibold leading-tight tracking-tight">{c.label}</span>
            </motion.button>
          )
        })}
        {onAdd && !arranging && (
          <motion.button
            layout whileTap={{ scale: 0.94 }} onClick={onAdd}
            className="flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-line-strong px-1 py-2 text-muted active:bg-surface-2"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-surface-3"><Plus className="size-[18px]" /></span>
            <span className="text-center text-[10.5px] font-semibold leading-tight">{t('Add')}</span>
          </motion.button>
        )}
      </div>
    </div>
  )
}
