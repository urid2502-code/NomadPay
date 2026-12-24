'use client'

import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import { CalendarRange, EyeOff, Paperclip, Pencil, Trash2, Users } from 'lucide-react'
import { memo, useRef, useState } from 'react'
import { useCategories } from '@/lib/client/hooks'
import { useApp, useT } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { formatDay } from '@/lib/dates'
import { isShared } from '@/lib/split'
import type { Expense, HomeCurrency } from '@/lib/types'
import { CategoryIcon } from './CategoryIcon'
import { ConfirmDialog } from './ConfirmDialog'
import { Flag } from './Flag'
import { haptic } from './ui'

export function ApplePayBadge({ small }: { small?: boolean }) {
  return (
    <span dir="ltr" className={`inline-flex items-center gap-0.5 rounded-md bg-ink font-semibold text-bg ${small ? 'px-1 py-px text-[9px]' : 'px-1.5 py-0.5 text-[10px]'}`}>
      <svg viewBox="0 0 14 17" className={small ? 'size-2' : 'size-2.5'} fill="currentColor" aria-hidden>
        <path d="M11.6 9c0-2 1.7-3 1.8-3.1-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.7 0-1.6-.8-2.7-.7C3.2 4.4 1.9 5.2 1.2 6.5c-1.5 2.6-.4 6.4 1 8.5.7 1 1.5 2.1 2.6 2.1s1.4-.7 2.7-.7 1.6.7 2.7.7 1.8-1 2.5-2.1c.8-1.2 1.1-2.3 1.1-2.4 0 0-2.2-.8-2.2-3.6ZM9.5 3c.6-.7 1-1.7.9-2.7-.8 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6.9.1 1.9-.5 2.5-1.2Z" />
      </svg>
      Pay
    </span>
  )
}

// Far enough that a curved thumb scroll through the list doesn't trigger it.
const THRESHOLD = 130

export const ExpenseRow = memo(ExpenseRowImpl, (a, b) => a.e === b.e && a.home === b.home && a.showDate === b.showDate && a.swipe === b.swipe && a.part?.index === b.part?.index && a.part?.count === b.part?.count)

/**
 * Expense list row. Tap to edit; with `swipe`, drag left to delete (with undo) or right to edit.
 * Gestures are physical (left = delete) in both LTR and RTL.
 * Memoised on the expense object: rows only re-render when that expense actually changes.
 */
/** `part`: this row is one day of an expense spread across days (amounts shown are that day's share). */
function ExpenseRowImpl({ e, home, onClick, showDate, swipe, part }: { e: Expense; home: HomeCurrency; onClick?: () => void; showDate?: boolean; swipe?: boolean; part?: { index: number; count: number } }) {
  const t = useT()
  const cats = useCategories()
  const x = useMotionValue(0)
  // Set while a drag is in progress so the pointer-up that ends a swipe is not treated as a tap.
  const dragged = useRef(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = async () => {
    setConfirmDelete(false)
    const { deleteExpense, saveExpense, showToast } = useApp.getState()
    await deleteExpense(e.id)
    showToast(t('Deleted “{title}”', { title: e.title }), 'info', { label: t('Undo'), run: () => void saveExpense({ ...e, deleted: undefined }) })
  }
  const editOpacity = useTransform(x, [0, THRESHOLD], [0, 1])
  const deleteOpacity = useTransform(x, [-THRESHOLD, 0], [1, 0])
  const foreign = e.currency !== home
  // The country the expense belongs to (shown next to the category).
  const dest = useApp((s) => (e.destinationId ? s.destinations.find((d) => d.id === e.destinationId && !d.deleted) : undefined))

  const onDragEnd = async (_: unknown, info: PanInfo) => {
    setTimeout(() => { dragged.current = false }, 50)
    if (info.offset.x < -THRESHOLD) {
      // Ask first: a swipe can happen by accident (or by someone who expects swiping left to edit).
      haptic(20)
      animate(x, 0, { type: 'spring', stiffness: 500, damping: 40 })
      setConfirmDelete(true)
      return
    }
    if (info.offset.x > THRESHOLD) {
      haptic(10)
      onClick?.()
    }
    animate(x, 0, { type: 'spring', stiffness: 500, damping: 40 })
  }

  const row = (
    <>
      <CategoryIcon id={e.category} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold" dir="auto">{e.title}</span>
          {e.source === 'apple_pay' && <ApplePayBadge small />}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 overflow-hidden text-xs text-muted">
          <span className="size-1.5 shrink-0 rounded-full" style={{ background: cats.meta(e.category).color }} />
          {showDate ? <span className="num shrink-0">{formatDay(e.date)}</span> : <span className="truncate">{cats.meta(e.category).label}</span>}
          {e.receipt && <Paperclip className="size-3 shrink-0" aria-label={t('Receipt attached')} />}
          {e.spreadUntil && <span className="num inline-flex shrink-0 items-center gap-0.5"><CalendarRange className="size-3" />{part ? t('Day {n} of {total}', { n: part.index, total: part.count }) : t('Spread')}</span>}
          {e.excludeFromBudget && <span className="inline-flex shrink-0 items-center gap-0.5"><EyeOff className="size-3" />{t('Excluded')}</span>}
          {isShared(e) && <span className="inline-flex shrink-0 items-center gap-0.5" aria-label={t('Split')}><Users className="size-3" />{t('Split')}</span>}
          {e.tags.slice(0, 1).map((tag) => <span key={tag} dir="ltr" className="truncate text-cyan">{tag}</span>)}
        </div>
      </div>
      <div className="shrink-0 text-end">
        {/* The country, small, always in the same place: above the price */}
        {dest && (
          <div className="mb-0.5 flex items-center justify-end gap-1 text-[10.5px] font-medium leading-none text-muted">
            <Flag d={dest} size="xs" className="shrink-0" />
            <span className="max-w-[90px] truncate" dir="auto">{dest.name}</span>
          </div>
        )}
        <div className={`num text-[15px] font-semibold ${e.excludeFromBudget ? 'text-muted' : ''}`}>
          {formatMoney(-e.homeAmount / (part?.count ?? 1), home)}
          {part && <span className="text-[11px] font-medium text-muted">{e.category === 'accommodation' ? t('/night') : t('/day')}</span>}
        </div>
        {foreign && <div className="num text-xs text-muted">{formatMoney(e.amount / (part?.count ?? 1), e.currency)}</div>}
      </div>
    </>
  )

  if (!swipe) {
    return (
      <motion.button data-expense-id={e.id} whileTap={{ scale: 0.985 }} onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-start transition-colors hover:bg-surface-2">
        {row}
      </motion.button>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="relative overflow-hidden rounded-2xl"
    >
      <div className="absolute inset-0 flex items-center justify-between" dir="ltr">
        <motion.div style={{ opacity: editOpacity }} className="flex h-full items-center gap-1.5 bg-indigo/90 px-5 text-sm font-bold text-white"><Pencil className="size-4" />{t('Edit')}</motion.div>
        <motion.div style={{ opacity: deleteOpacity }} className="flex h-full items-center gap-1.5 bg-coral/90 px-5 text-sm font-bold text-white">{t('Delete')}<Trash2 className="size-4" /></motion.div>
      </div>
      <motion.div
        drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={0.7} onDragEnd={onDragEnd}
        onDragStart={() => { dragged.current = true }}
        onTap={() => { if (!dragged.current) onClick?.() }} style={{ x }} data-expense-id={e.id}
        className="relative flex w-full cursor-pointer touch-pan-y items-center gap-3 rounded-2xl bg-surface px-2 py-2.5 text-start will-change-transform active:bg-surface-2"
      >
        {row}
      </motion.div>
      <ConfirmDialog
        open={confirmDelete} title={t('Delete “{title}”?', { title: e.title })}
        confirmLabel={t('Delete')} cancelLabel={t('Cancel')} icon={<Trash2 className="size-5" />}
        onConfirm={() => void remove()} onCancel={() => setConfirmDelete(false)}
      />
    </motion.div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />
}

export function PageSkeleton() {
  return (
    <div className="space-y-4 px-4 pt-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-56 w-full rounded-3xl" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-4 w-14" />
        </div>
      ))}
    </div>
  )
}
