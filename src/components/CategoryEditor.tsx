'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CATEGORY_SWATCHES, glyphOn } from '@/lib/categories'
import { useAppState, useT } from '@/lib/client/store'
import { GLYPH_GROUPS, suggestGlyph, type GlyphId } from '@/lib/glyphs'
import { uid } from '@/lib/ids'
import type { CustomCategory } from '@/lib/types'
import { CategoryTile, Glyph } from './CategoryIcon'
import { haptic } from './ui'

const groupOf = (g: GlyphId) => Math.max(0, GLYPH_GROUPS.findIndex((x) => x.glyphs.includes(g)))

/**
 * Pop-up to add a custom category or change one: name, colour and icon. The icon follows the name as it is typed
 * ("Yoga" → lotus) until one is picked by hand.
 */
export function CategoryEditor({ open, category, onClose, onSaved }: {
  open: boolean
  /** The category to change; none to add a new one. */
  category?: CustomCategory | null
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const t = useT()
  const { trip, saveTrip, showToast } = useAppState('trip', 'saveTrip', 'showToast')
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState(CATEGORY_SWATCHES[0])
  const [glyph, setGlyph] = useState<GlyphId>('other')
  const [picked, setPicked] = useState(false)
  const [group, setGroup] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useEffect(() => setTarget(document.body), [])

  // Fresh form each time it opens.
  useEffect(() => {
    if (!open) return
    const used = new Set((trip.customCategories ?? []).map((c) => c.color))
    setName(category?.label ?? '')
    setColor(category?.color ?? CATEGORY_SWATCHES.find((c) => !used.has(c)) ?? CATEGORY_SWATCHES[0])
    setGlyph(category?.glyph ?? 'other')
    setPicked(!!category)
    setGroup(category ? groupOf(category.glyph) : 0)
    setConfirmDelete(false)
  }, [open, category, trip.customCategories])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose])

  const typeName = (v: string) => {
    setName(v)
    if (picked) return
    const g = suggestGlyph(v) ?? 'other'
    setGlyph(g)
    if (g !== 'other') setGroup(groupOf(g))
  }
  const custom = trip.customCategories ?? []
  const save = async () => {
    const label = name.trim()
    if (!label) return
    if (category) {
      await saveTrip({ customCategories: custom.map((c) => (c.id === category.id ? { ...c, label, color, glyph } : c)) })
      showToast(t('Category “{name}” updated', { name: label }), 'success')
      onSaved?.(category.id)
    } else {
      const id = uid('cat')
      await saveTrip({ customCategories: [...custom, { id, label, color, glyph }] })
      showToast(t('Category “{name}” added', { name: label }), 'success')
      onSaved?.(id)
    }
    haptic(8)
    onClose()
  }
  const remove = async () => {
    if (!category) return
    if (!confirmDelete) { setConfirmDelete(true); return }
    await saveTrip({ customCategories: custom.filter((c) => c.id !== category.id) })
    showToast(t('Category “{name}” deleted', { name: category.label }), 'success')
    onClose()
  }

  if (!target) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        // Near the top, so the keyboard never covers it.
        <div className="fixed inset-0 z-[55] flex items-start justify-center px-4 pt-[max(env(safe-area-inset-top),44px)]" role="dialog" aria-modal data-no-sheet-drag>
          <motion.div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
          <motion.div
            className="relative flex max-h-[min(640px,calc(100dvh-80px))] w-full max-w-[400px] flex-col overflow-hidden rounded-[28px] border border-line bg-surface shadow-2xl"
            initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 520, damping: 36 }}
          >
            <div className="flex items-center justify-between px-5 pt-4">
              <div className="font-display text-[17px] font-extrabold">{category ? t('Edit category') : t('New category')}</div>
              <button onClick={onClose} className="grid size-8 place-items-center rounded-full bg-surface-2 text-muted" aria-label={t('Close')}><X className="size-4" /></button>
            </div>

            {/* Preview + name */}
            <div className="flex items-center gap-3 px-5 pt-4">
              <motion.div key={`${glyph}${color}`} initial={{ scale: 0.85 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
                <CategoryTile color={color} glyph={glyph} className="size-14 rounded-2xl" glyphClass="size-7" />
              </motion.div>
              <input
                className="field h-14 flex-1 text-[15px] font-semibold" placeholder={t('Name, e.g. Yoga, 7-Eleven, Fees')} value={name} dir="auto"
                enterKeyHint="done" onChange={(e) => typeName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              />
            </div>

            {/* Colours */}
            <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto px-5 py-1">
              {CATEGORY_SWATCHES.map((c) => (
                <button key={c} onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
                  className={`grid size-8 shrink-0 place-items-center rounded-full ${color === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c }}>
                  {color === c && <Check className="size-4" color={glyphOn(c)} strokeWidth={3} />}
                </button>
              ))}
            </div>

            {/* Icons, one group at a time */}
            <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto px-5">
              {GLYPH_GROUPS.map((g, i) => (
                <button key={g.label} onClick={() => setGroup(i)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${group === i ? 'bg-ink text-bg' : 'bg-surface-2 text-muted'}`}>
                  {t(g.label)}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-1">
              <div className="grid grid-cols-6 gap-2">
                {GLYPH_GROUPS[group].glyphs.map((g) => (
                  <motion.button
                    key={g} whileTap={{ scale: 0.88 }} onClick={() => { setGlyph(g); setPicked(true); haptic(4) }} aria-label={g} aria-pressed={glyph === g}
                    className={`grid aspect-square place-items-center rounded-2xl transition-colors ${glyph === g ? '' : 'bg-surface-2 text-ink/80'}`}
                    style={glyph === g ? { background: color, color: glyphOn(color), boxShadow: `0 6px 16px -8px ${color}` } : undefined}
                  >
                    <Glyph glyph={g} className="size-5" />
                  </motion.button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 p-5 pt-4">
              {category && (
                <button onClick={remove} className={`flex items-center justify-center gap-1.5 rounded-2xl px-4 py-3 text-sm font-bold ${confirmDelete ? 'bg-coral text-white' : 'bg-coral/12 text-coral'}`}>
                  <Trash2 className="size-4" />{confirmDelete ? t('Delete?') : ''}
                </button>
              )}
              <button onClick={save} disabled={!name.trim()} className="flex-1 rounded-2xl bg-aurora py-3 text-[15px] font-extrabold text-on-accent disabled:opacity-40">
                {category ? t('Save') : t('Add category')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    target,
  )
}
