'use client'

import { motion } from 'framer-motion'
import { Globe2, Pencil, Plus, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { useAppState, useT } from '@/lib/client/store'
import { DestinationEditor } from './DestinationEditor'
import { Flag } from './Flag'
import { Wordmark } from './Logo'
import { TripSheet } from './TripSheet'

/** Top-right account button: Google photo + first name (opens Settings). A dot shows sync problems. */
export function ProfileButton() {
  const { sync, online } = useAppState('sync', 'online')
  const t = useT()
  const user = sync.user
  const name = user ? (user.name?.split(' ')[0] || user.email.split('@')[0]) : t('Sign in')
  const dot = !online ? 'bg-amber' : sync.status === 'error' ? 'bg-coral' : sync.status === 'syncing' || sync.pending ? 'bg-aurora animate-pulse' : null
  return (
    <Link href="/settings" className="inline-flex max-w-[45%] shrink-0 items-center gap-2 rounded-full bg-surface-2 py-1 pe-3 ps-1 text-[13px] font-semibold active:bg-surface-3" aria-label={t('Settings')}>
      <span className="relative shrink-0">
        {user?.avatar
          ? <img src={user.avatar} alt="" referrerPolicy="no-referrer" className="size-7 rounded-full object-cover" />
          : <span className="grid size-7 place-items-center rounded-full bg-aurora/15 text-aurora">{user ? name.slice(0, 1).toUpperCase() : <UserRound className="size-4" />}</span>}
        {dot && <span className={`absolute -bottom-0.5 -end-0.5 size-2.5 rounded-full ring-2 ring-surface-2 ${dot}`} />}
      </span>
      <span className={`truncate ${user ? '' : 'text-aurora'}`} dir="auto">{name}</span>
    </Link>
  )
}

/** Same header on every page: the NomadPay wordmark, plus the account button. `page` names the screen for screen readers. */
export function AppHeader({ page, children }: { page: string; children?: ReactNode }) {
  return (
    <header className="glass sticky top-0 z-30 border-b border-line pt-[env(safe-area-inset-top)]">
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
  const { scope, setScope, destinations, showToast, scopeEdit, setScopeEdit, deleteDestination } = useAppState('scope', 'setScope', 'destinations', 'showToast', 'scopeEdit', 'setScopeEdit', 'deleteDestination')
  const t = useT()
  const [adding, setAdding] = useState(false)
  // Newest leg first (latest start date), after "Total trip".
  const newestFirst = [...destinations].sort((a, b) => b.startDate.localeCompare(a.startDate) || b.endDate.localeCompare(a.endDate))
  const items = [{ id: 'trip', label: t('Total trip'), d: null }, ...newestFirst.map((d) => ({ id: d.id, label: d.name, d }))]
  return (
    <div className="fade-end no-scrollbar -mx-4 -mb-2 mt-0.5 flex items-center gap-1.5 overflow-x-auto px-4 pb-2 pt-2">
      {items.map((i) => {
        const active = scope === i.id
        return (
          <button key={i.id} onClick={() => (active ? setScopeEdit(i.id) : setScope(i.id))} className={`relative shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${active ? (i.d ? 'text-white' : 'text-aurora dark:text-on-accent') : 'text-muted hover:text-ink'}`}>
            {/* Destination glow: the flag gradient itself, blurred, on its own element. A box-shadow on the shared-layout
                pill kept the theme glow it animated from (Total trip), so a Thai pill glowed in the accent colour. */}
            {active && i.d && <motion.span key={i.id} aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 0.7 }} transition={{ duration: 0.35, delay: 0.12 }} className="pointer-events-none absolute inset-x-1.5 bottom-[-3px] top-1.5 rounded-full blur-[9px]" style={{ background: `linear-gradient(90deg, ${i.d.gradient[0]}, ${i.d.gradient[1]})` }} />}
            {active && <motion.span layoutId="scope-pill" className="scope-active absolute inset-0 rounded-full" style={i.d ? { background: `linear-gradient(90deg, ${i.d.gradient[0]}, ${i.d.gradient[1]})`, boxShadow: 'none' } : undefined} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative inline-flex items-center gap-1.5">
              {i.d ? <Flag d={i.d} size="xs" /> : <Globe2 className="size-3.5" />}{i.label}
              {active && <Pencil className="size-3" aria-label={t('Edit')} />}
            </span>
          </button>
        )
      })}
      <motion.button
        whileTap={{ scale: 0.9 }}
        onClick={() => setAdding(true)}
        className="grid size-8 shrink-0 place-items-center rounded-full border border-dashed border-aurora/50 text-aurora hover:bg-aurora/10"
        aria-label={t('Add destination')} title={t('Add destination')}
      >
        <Plus className="size-4" />
      </motion.button>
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
