'use client'

import { AlertTriangle, Check, CloudOff, CloudUpload, RefreshCw, WifiOff } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useAppState, useT } from '@/lib/client/store'

export type BackupState = 'backed' | 'saving' | 'waiting' | 'error' | 'local'

const COLORS: Record<BackupState, string> = {
  backed: '#30D158',
  saving: 'var(--accent)',
  waiting: 'var(--gold)',
  error: 'var(--coral)',
  local: 'var(--gold)',
}

/** Re-render every 30s so "2 min ago" stays true. */
function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** One answer to "are my expenses safe?", shared by the profile button and Settings. */
export function useBackupStatus() {
  const { sync, online } = useAppState('sync', 'online')
  const t = useT()
  const now = useNow()

  const ago = (ts: number) => {
    const min = Math.floor((now - ts) / 60_000)
    if (min < 1) return t('just now')
    if (min < 60) return t('{n} min ago', { n: min })
    const h = Math.floor(min / 60)
    if (h < 24) return t('{n} h ago', { n: h })
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }

  let state: BackupState
  let title: string
  let detail: string
  if (!sync.user) {
    state = 'local'
    title = t('Not backed up')
    detail = t('Saved only on this phone. Sign in to back it up.')
  } else if (sync.status === 'error') {
    state = 'error'
    title = t('Backup paused')
    detail = sync.error ?? t('Something went wrong. Your expenses are still on this phone.')
  } else if (sync.pending > 0 && !online) {
    state = 'waiting'
    title = t('{n} changes waiting for internet', { n: sync.pending })
    detail = t('Saved on this phone. They will back up as soon as you are online.')
  } else if (sync.pending > 0 || (sync.status === 'syncing' && !sync.lastSyncAt)) {
    state = 'saving'
    title = t('Backing up…')
    detail = t('Saved on this phone, uploading to the cloud.')
  } else {
    state = 'backed'
    title = t('Backed up in the cloud')
    detail = sync.lastSyncAt ? t('Last backup {when}', { when: ago(sync.lastSyncAt) }) : t('Up to date')
  }
  return { state, title, detail, color: COLORS[state] }
}

const ICONS: Record<BackupState, ReactNode> = {
  backed: <Check className="size-full" strokeWidth={3.5} />,
  saving: <CloudUpload className="size-full" strokeWidth={2.5} />,
  waiting: <WifiOff className="size-full" strokeWidth={2.5} />,
  error: <AlertTriangle className="size-full" strokeWidth={2.5} />,
  local: <CloudOff className="size-full" strokeWidth={2.5} />,
}

/** Small badge on the profile avatar: a green tick when everything is in the cloud. */
export function BackupBadge({ show = true }: { show?: boolean }) {
  const { state, color, title } = useBackupStatus()
  if (!show) return null
  return (
    <span
      aria-label={title} title={title}
      className={`absolute -bottom-1 -end-1 grid size-[15px] place-items-center rounded-full p-[2.5px] text-black ring-2 ring-surface-2 ${state === 'saving' ? 'animate-pulse' : ''}`}
      style={{ background: color }}
    >
      {ICONS[state]}
    </span>
  )
}

/** The big, reassuring line at the top of Settings › Account. */
export function BackupStatusRow({ onRetry }: { onRetry?: () => void }) {
  const { state, title, detail, color } = useBackupStatus()
  const t = useT()
  return (
    <div
      className="flex items-center gap-3 rounded-2xl p-3"
      style={{ background: `color-mix(in srgb, ${color} 13%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 30%, transparent)` }}
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-full p-2 text-black ${state === 'saving' ? 'animate-pulse' : ''}`} style={{ background: color }}>
        {ICONS[state]}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold" style={{ color }}>{title}</div>
        <div className="num text-xs text-muted">{detail}</div>
      </div>
      {onRetry && (state === 'error' || state === 'saving') && (
        <button onClick={onRetry} aria-label={t('Sync')} className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2">
          <RefreshCw className={`size-3.5 ${state === 'saving' ? 'animate-spin' : ''}`} />
        </button>
      )}
    </div>
  )
}
