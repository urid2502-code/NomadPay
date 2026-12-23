'use client'

import { motion, Reorder, useDragControls } from 'framer-motion'
import { Check, Globe2, Pencil, Plus, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { useAppState, useT } from '@/lib/client/store'
import { DestinationEditor } from './DestinationEditor'
import { Flag } from './Flag'
import { Wordmark } from './Logo'
import { TripSheet } from './TripSheet'
import { orderedLegs } from '@/lib/legOrder'
import type { Destination } from '@/lib/types'
import { BackupBadge } from './BackupStatus'
import { haptic } from './ui'

/** Top-right account button: Google photo + first name (opens Settings). A badge shows whether the expenses are backed up. */
export function ProfileButton() {
  const { sync, expenses } = useAppState('sync', 'expenses')
  const hasOwnData = expenses.some((e) => !e.deleted && !e.id.startsWith('seed_'))
  const t = useT()
  const user = sync.user
  const name = user ? (user.name?.split(' ')[0] || user.email.split('@')[0]) : t('Sign in')
  return (
    <Link href="/settings" className="inline-flex max-w-[45%] shrink-0 items-center gap-2 rounded-full bg-surface-2 py-1 pe-3 ps-1 text-[13px] font-semibold active:bg-surface-3" aria-label={t('Settings')}>
      <span className="relative shrink-0">
        {user?.avatar
          ? <img src={user.avatar} alt="" referrerPolicy="no-referrer" className="size-7 rounded-full object-cover" />
          : <span className="grid size-7 place-items-center rounded-full bg-aurora/15 text-aurora">{user ? name.slice(0, 1).toUpperCase() : <UserRound className="size-4" />}</span>}
        {/* Backup state at a glance: green tick = in the cloud. Signed out with nothing of your own yet: no badge. */}
        <BackupBadge show={!!user || hasOwnData} />
      </span>
      <span className={`truncate ${user ? '' : 'text-aurora'}`} dir="auto">{name}</span>
    </Link>
  )
}

/** Same header on every page: the NomadPay wordmark, plus the account button. `page` names the screen for screen readers. */
export function AppHeader({ page, children }: { page: string; children?: ReactNode }) {
  return (
    <header className="glass sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      {/* A soft fade into the page instead of a hard edge (the dark header is darker than the page). */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-full h-7 bg-gradient-to-b from-[var(--glass)] to-transparent" />
      <div className="mx-auto max-w-lg px-4 pb-2.5 pt-3">
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 flex-1 truncate font-display text-[22px] font-extrabold leading-9 tracking-tight" dir="ltr" aria-label={`NomadPay – ${page}`}>
            <Link href="/"><Wordmark /></Link>
          </h1>
          <ProfileButton />
        </div>
        {children}
      </div>
    </header>
  )
}

/** Total trip ↔ destination switcher shared by Home and Stats. Tapping the active pill edits that trip / country. */
export function ScopeSwitcher() {
  const { scope, setScope, destinations, showToast, scopeEdit, setScopeEdit, deleteDestination, reorderDestinations } = useAppState('scope', 'setScope', 'destinations', 'showToast', 'scopeEdit', 'setScopeEdit', 'deleteDestination', 'reorderDestinations')
  const t = useT()
  const [adding, setAdding] = useState(false)
  // Long-press a country to arrange them, like apps on the home screen. The order is saved when a pill is dropped.
  const [arranging, setArranging] = useState(false)
  const [draft, setDraft] = useState<string[] | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const holding = useRef(false)
  // The user's own order once they have arranged it; newest leg first until then. "Total trip" always leads.
  const legs = orderedLegs(destinations)
  const byId = new Map(legs.map((d) => [d.id, d]))
  const ids = draft ? [...draft.filter((id) => byId.has(id)), ...legs.filter((d) => !draft.includes(d.id)).map((d) => d.id)] : legs.map((d) => d.id)

  // While a pill is held, the finger moves the pill, not the page (iOS ignores touch-action set mid-gesture).
  useEffect(() => {
    const el = strip.current
    if (!el) return
    const stop = (e: TouchEvent) => { if (holding.current) e.preventDefault() }
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [])
  // A tap anywhere else ends arranging.
  useEffect(() => {
    if (!arranging) return
    const off = (e: PointerEvent) => { if (!strip.current?.contains(e.target as Node)) setArranging(false) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [arranging])

  const drop = async () => {
    holding.current = false
    if (!draft) return
    await reorderDestinations(ids)
    setDraft(null)
  }

  return (
    <div ref={strip} className="fade-end no-scrollbar -mx-4 -mb-2 mt-0.5 flex items-center gap-1.5 overflow-x-auto px-4 pb-2 pt-2">
      <PillFace
        active={scope === 'trip'} label={t('Total trip')} editLabel={t('Edit')}
        onClick={() => (arranging ? setArranging(false) : scope === 'trip' ? setScopeEdit('trip') : setScope('trip'))}
      />
      <Reorder.Group as="div" axis="x" values={ids} onReorder={setDraft} className="flex shrink-0 items-center gap-1.5">
        {ids.map((id) => {
          const d = byId.get(id)!
          return (
            <ScopePill
              key={id} d={d} active={scope === id} arranging={arranging} holding={holding} editLabel={t('Edit')}
              onTap={() => (scope === id ? setScopeEdit(id) : setScope(id))}
              onHold={() => setArranging(true)}
              onDrop={drop}
            />
          )
        })}
      </Reorder.Group>
      {arranging ? (
        <motion.button
          initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.9 }}
          onClick={() => setArranging(false)}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-aurora px-3 text-[13px] font-bold text-on-accent"
        >
          <Check className="size-3.5" />{t('Done')}
        </motion.button>
      ) : (
      <motion.button
        whileTap={{ scale: 0.9 }}
        onClick={() => setAdding(true)}
        className="grid size-8 shrink-0 place-items-center rounded-full border border-dashed border-aurora/50 text-aurora hover:bg-aurora/10"
        aria-label={t('Add destination')} title={t('Add destination')}
      >
        <Plus className="size-4" />
      </motion.button>
      )}
      <DestinationEditor
        key={adding ? 'new-open' : 'new-closed'}
        value={adding ? 'new' : null}
        onClose={() => setAdding(false)}
        onDelete={() => setAdding(false)}
        onSaved={(d) => { setAdding(false); setScope(d.id); showToast(t('{name} saved', { name: d.name }), 'success') }}
      />
      <TripSheet open={scopeEdit === 'trip'} onClose={() => setScopeEdit(null)} />
      <DestinationEditor
        key={`edit-${scopeEdit ?? 'none'}`}
        value={destinations.find((d) => d.id === scopeEdit) ?? null}
        onClose={() => setScopeEdit(null)}
        onDelete={async (id) => { await deleteDestination(id); setScopeEdit(null); setScope('trip'); showToast(t('Destination removed'), 'info') }}
      />
    </div>
  )
}

/** One country pill. Hold it to start arranging (and keep dragging without lifting the finger); while arranging they wiggle. */
function ScopePill({ d, active, arranging, holding, editLabel, onTap, onHold, onDrop }: {
  d: Destination; active: boolean; arranging: boolean; holding: MutableRefObject<boolean>; editLabel: string
  onTap: () => void; onHold: () => void; onDrop: () => void
}) {
  const controls = useDragControls()
  const timer = useRef<number | undefined>(undefined)
  const origin = useRef<{ x: number; y: number } | null>(null)
  const held = useRef(false)
  const [lifted, setLifted] = useState(false)
  const cancel = () => { window.clearTimeout(timer.current); origin.current = null }
  const release = () => { cancel(); holding.current = false; setLifted(false) }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <Reorder.Item
      as="div" value={d.id} dragListener={false} dragControls={controls} onDragEnd={() => { setLifted(false); onDrop() }}
      className={`relative shrink-0 select-none rounded-full [-webkit-touch-callout:none] ${arranging ? 'touch-none' : ''} ${lifted ? 'bg-surface-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]' : ''}`}
      style={{ zIndex: lifted ? 20 : 0 }}
      animate={{ rotate: arranging && !lifted ? [-1.8, 1.8] : 0, scale: lifted ? 1.12 : 1 }}
      transition={{
        rotate: arranging && !lifted ? { repeat: Infinity, repeatType: 'mirror', duration: 0.13, ease: 'easeInOut' } : { duration: 0.12 },
        scale: { type: 'spring', stiffness: 600, damping: 30 },
      }}
      onPointerDown={(e) => {
        held.current = false
        if (arranging) { holding.current = true; setLifted(true); controls.start(e); return }
        origin.current = { x: e.clientX, y: e.clientY }
        const ev = e.nativeEvent
        timer.current = window.setTimeout(() => {
          held.current = true; holding.current = true
          setLifted(true); onHold(); haptic(12)
          controls.start(ev)
        }, 450)
      }}
      onPointerMove={(e) => { if (origin.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 8) cancel() }}
      onPointerUp={release} onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <PillFace
        d={d} active={active} label={d.name} editLabel={editLabel}
        onClick={() => { if (held.current || arranging) { held.current = false; return } onTap() }}
      />
    </Reorder.Item>
  )
}

function PillFace({ d, active, label, editLabel, onClick }: { d?: Destination; active: boolean; label: string; editLabel: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`relative shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${active ? (d ? 'text-white' : 'text-aurora dark:text-on-accent') : 'text-muted hover:text-ink'}`}>
      {/* Destination glow: the flag colours as a shadow on its own element (no blur filter – iOS draws tiles around those). A box-shadow on the shared-layout
          pill kept the theme glow it animated from (Total trip), so a Thai pill glowed in the accent colour. */}
      {active && d && <motion.span key={d.id} aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 0.7 }} transition={{ duration: 0.35, delay: 0.12 }} className="pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: `-7px 4px 14px -3px ${d.gradient[0]}, 7px 4px 14px -3px ${d.gradient[1]}` }} />}
      {active && <motion.span layoutId="scope-pill" className="scope-active absolute inset-0 rounded-full" style={d ? { background: `linear-gradient(90deg, ${d.gradient[0]}, ${d.gradient[1]})`, boxShadow: 'none' } : undefined} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
      <span className="relative inline-flex items-center gap-1.5 whitespace-nowrap">
        {d ? <Flag d={d} size="xs" /> : <Globe2 className="size-3.5" />}{label}
        {active && <Pencil className="size-3" aria-label={editLabel} />}
      </span>
    </button>
  )
}
