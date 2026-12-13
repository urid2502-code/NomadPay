'use client'

import { motion } from 'framer-motion'
import { CloudOff, Globe2, LogIn, Plus, RefreshCw, Settings } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { useApp, useT } from '@/lib/client/store'
import { DestinationEditor } from './DestinationEditor'
import { Flag } from './Flag'
import { LogoMark } from './Logo'

export function SyncBadge() {
  const { sync, online, syncNow } = useApp()
  const t = useT()
  const router = useRouter()
  const signedOut = !sync.user
  const label = !online ? t('Offline') : signedOut ? t('Sign in') : sync.status === 'syncing' ? t('Syncing') : sync.status === 'error' ? t('Sync error') : sync.pending ? t('{n} queued', { n: sync.pending }) : t('Synced')
  const color = !online || sync.status === 'error' ? 'text-amber' : signedOut ? 'text-aurora' : 'text-muted'
  return (
    <button
      onClick={() => (signedOut || sync.status === 'error' ? router.push('/settings') : void syncNow())}
      title={sync.error ?? (sync.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleTimeString() : undefined)}
      className={`inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-1 text-[11px] font-semibold ${color}`}
    >
      {!online ? <CloudOff className="size-3" /> : signedOut ? <LogIn className="size-3" /> : <RefreshCw className={`size-3 ${sync.status === 'syncing' ? 'animate-spin' : ''}`} />}
      <span className="num">{label}</span>
    </button>
  )
}

const iconBtn = 'grid size-9 place-items-center rounded-full bg-surface-2 text-muted hover:text-ink'

export function AppHeader({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  const t = useT()
  return (
    <header className="glass sticky top-0 z-30 border-b border-line pt-[env(safe-area-inset-top)]">
      <div className="mx-auto max-w-lg px-4 pb-2.5 pt-3">
        <div className="flex items-center gap-2">
          <Link href="/" aria-label="NomadPay"><LogoMark className="size-9" /></Link>
          <div className="min-w-0 flex-1">
            {subtitle && <div className="truncate text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{subtitle}</div>}
            <h1 className="truncate font-display text-[20px] font-extrabold leading-tight tracking-tight" dir={typeof title === 'string' ? 'auto' : undefined}>{title}</h1>
          </div>
          <SyncBadge />
          <Link href="/settings" className={iconBtn} aria-label={t('Settings')}><Settings className="size-4" /></Link>
        </div>
        {children}
      </div>
    </header>
  )
}

/** Total trip ↔ destination switcher shared by Home and Stats. */
export function ScopeSwitcher() {
  const { scope, setScope, destinations, showToast } = useApp()
  const t = useT()
  const [adding, setAdding] = useState(false)
  // Newest leg first (latest start date), after "Total trip".
  const newestFirst = [...destinations].sort((a, b) => b.startDate.localeCompare(a.startDate) || b.endDate.localeCompare(a.endDate))
  const items = [{ id: 'trip', label: t('Total trip'), d: null }, ...newestFirst.map((d) => ({ id: d.id, label: d.name, d }))]
  return (
    <div className="no-scrollbar -mx-4 mt-2.5 flex items-center gap-1.5 overflow-x-auto px-4" style={{ maskImage: 'linear-gradient(90deg, #000 88%, transparent)', WebkitMaskImage: 'linear-gradient(90deg, #000 88%, transparent)' }}>
      {items.map((i) => {
        const active = scope === i.id
        return (
          <button key={i.id} onClick={() => setScope(i.id)} className={`relative shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${active ? (i.d ? 'text-white' : 'text-on-accent') : 'text-muted hover:text-ink'}`}>
            {active && <motion.span layoutId="scope-pill" className="neon-glow absolute inset-0 rounded-full bg-gradient-to-r from-neon to-aurora" style={i.d ? { background: `linear-gradient(90deg, ${i.d.gradient[0]}, ${i.d.gradient[1]})`, boxShadow: `0 6px 20px -8px ${i.d.gradient[0]}` } : undefined} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative inline-flex items-center gap-1.5">{i.d ? <Flag d={i.d} size="xs" /> : <Globe2 className="size-3.5" />}{i.label}</span>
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
    </div>
  )
}
