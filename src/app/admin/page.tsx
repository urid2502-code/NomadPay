'use client'

import { ArchiveRestore, CheckCircle2, Cloud, FileUp, Loader2, Lock, Search, ShieldAlert, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AppHeader } from '@/components/AppHeader'
import { SectionTitle } from '@/components/ui'
import { useAppState, useT } from '@/lib/client/store'
import {
  backupNow, currentRecords, downloadSnapshot, isOwner, listSnapshots, listUsers, openBackup, restoreRecords, type Snapshot,
} from '@/lib/client/ownerApi'
import { backupRecords, photosLeftOut, planRestore, type BackupFile, type RestorePlan } from '@/lib/restore'
import type { Expense } from '@/lib/types'

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const fromName = (name: string) => {
  const m = name.match(/(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})/)
  return m ? when(`${m[1]}T${m[2]}:${m[3]}:00Z`) : name
}

/** Owner-only: bring one account back from a weekly backup, adding only what the account does not have now. */
/** The source that reads what users deleted from the server now, instead of a backup file. */
const LIVE = 'deleted-on-server'

export default function RestorePage() {
  const t = useT()
  const { sync, signIn } = useAppState('sync', 'signIn')
  const [owner, setOwner] = useState<boolean | null>(null)
  const [snaps, setSnaps] = useState<Snapshot[] | null>(null)
  const [source, setSource] = useState<string>('') // snapshot name, LIVE for what users deleted in the app, or '' for an uploaded file
  const [upload, setUpload] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [backup, setBackup] = useState<BackupFile | null>(null)
  const [query, setQuery] = useState('')
  const [userId, setUserId] = useState<string | null>(null)
  const [plan, setPlan] = useState<RestorePlan | null>(null)
  /** Account that receives the data: the same one by default, or another (e.g. a new Google account). */
  const [targetId, setTargetId] = useState<string | null>(null)
  const [liveUsers, setLiveUsers] = useState<{ id: string; email: string; name: string | null }[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    if (!sync.user) return
    let live = true
    isOwner().then((o) => {
      if (!live) return
      setOwner(o)
      if (o) listSnapshots().then((s) => { if (live) { setSnaps(s); setSource((cur) => cur || s[0]?.name || '') } }).catch((e: Error) => setError(e.message))
    }).catch((e: Error) => live && setError(e.message))
    return () => { live = false }
  }, [sync.user])

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label)
    setError(null)
    try {
      await job()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const open = () => run(t('Opening backup…'), async () => {
    if (source === LIVE) {
      setBackup(await deletedOnServer())
      setUserId(null)
      setPlan(null)
      setDone(null)
      return
    }
    const zip = source ? await downloadSnapshot(source) : upload
    if (!zip) throw new Error(t('Choose a backup first'))
    setBackup(await openBackup(zip, password))
    setUserId(null)
    setPlan(null)
    setDone(null)
  })

  /**
   * Everything users deleted in the app, read from the server now: a delete only marks a record as deleted and
   * keeps its content, so it can come back even if it was entered and deleted between two backups.
   */
  const deletedOnServer = async (): Promise<BackupFile> => {
    const users = await listUsers()
    setLiveUsers(users)
    const records: BackupFile['records'] = []
    for (const u of users) {
      for (const r of await currentRecords(u.id)) {
        // Only deleted expenses (and the rest of the account, so destinations and categories they use come back).
        if (r.kind === 'expense' && !r.deleted) continue
        records.push({ user_id: u.id, id: r.id, kind: r.kind, data: r.data, updated_at: r.updatedAt, deleted: r.kind === 'expense' ? false : !!r.deleted })
      }
    }
    return { app: 'NomadPay', createdAt: new Date().toISOString(), note: LIVE, users, records }
  }
  const isLive = backup?.note === LIVE

  const accounts = useMemo(() => {
    if (!backup) return []
    const q = query.trim().toLowerCase()
    return backup.users
      .map((u) => ({
        ...u,
        expenses: backup.records.filter((r) => r.user_id === u.id && r.kind === 'expense' && !r.deleted).length,
      }))
      .filter((u) => !q || u.email?.toLowerCase().includes(q) || u.name?.toLowerCase().includes(q))
      .sort((a, b) => b.expenses - a.expenses)
  }, [backup, query])

  const compare = async (from: string, into: string) =>
    setPlan(planRestore(backupRecords(backup!, from), await currentRecords(into), photosLeftOut(backup!, from)))

  const pick = (id: string) => run(t('Comparing with the account now…'), async () => {
    setUserId(id)
    setTargetId(id)
    setDone(null)
    setPlan(null)
    if (!liveUsers.length) setLiveUsers(await listUsers())
    await compare(id, id)
  })

  const pickTarget = (id: string) => run(t('Comparing with the account now…'), async () => {
    setTargetId(id)
    setDone(null)
    setPlan(null)
    await compare(userId!, id)
  })

  const account = backup?.users.find((u) => u.id === userId)
  const targets = useMemo(() => {
    const list = [...liveUsers]
    if (account && !list.some((u) => u.id === account.id)) list.unshift({ id: account.id, email: account.email, name: account.name })
    return list
  }, [liveUsers, account])
  const target = targets.find((u) => u.id === targetId)

  const restore = () => run(t('Restoring…'), async () => {
    if (!plan || !userId || !targetId) return
    if (!confirm(t('Restore {n} expenses to {email}? Nothing that is in the account now will be changed.', { n: plan.expenses, email: target?.email ?? '' }))) return
    const res = await restoreRecords(targetId, plan.records)
    setDone(t('Restored {n} items. Their app picks them up within seconds the next time it is open.', { n: res.written }))
    await compare(userId, targetId)
  })

  const backupNowClick = () => run(t('Backing up…'), async () => {
    await backupNow()
    setSnaps(await listSnapshots())
    setDone(t('Backup saved in Supabase'))
  })

  if (!sync.user || owner === false) {
    return (
      <>
        <AppHeader page={t('Restore')} />
        <div className="card mx-4 mt-4 space-y-3 p-5 text-sm">
          <div className="flex items-center gap-2 font-bold"><ShieldAlert className="size-5 text-coral" />{t('Only the app owner can open this page')}</div>
          {!sync.user && <button onClick={() => void signIn()} className="w-full rounded-2xl bg-white py-3 font-bold text-[#1f1f1f]">{t('Continue with Google')}</button>}
          <Link href="/settings" className="block font-semibold text-aurora">{t('Back to Settings')}</Link>
        </div>
      </>
    )
  }

  const card = 'card space-y-3 p-4 text-sm'
  return (
    <>
      <AppHeader page={t('Restore')} />
      <div className="px-4 pb-10 pt-2">
        {owner === null && <div className="flex items-center gap-2 p-4 text-sm text-muted"><Loader2 className="size-4 animate-spin" />{t('Checking…')}</div>}

        {owner && (
          <>
            <SectionTitle>{t('1 · Backup')}</SectionTitle>
            <div className={card}>
              <p className="text-xs text-muted">{t('A copy is saved in Supabase every day (on Sundays it is also emailed to you). Pick one, or upload the zip from an email.')}</p>
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {snaps === null && <div className="flex items-center gap-2 text-muted"><Loader2 className="size-4 animate-spin" />{t('Loading…')}</div>}
                {snaps?.length === 0 && <div className="text-muted">{t('No backups in Supabase yet')}</div>}
                {snaps?.map((s) => (
                  <label key={s.name} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 ${source === s.name ? 'border-aurora bg-aurora/10' : 'border-line'}`}>
                    <input type="radio" name="src" className="accent-[var(--accent)]" checked={source === s.name} onChange={() => setSource(s.name)} />
                    <Cloud className="size-4 text-aurora" />
                    <span className="flex-1 font-semibold">{fromName(s.name)}</span>
                    <span className="num text-xs text-muted">{s.size >= 1024 * 1024 ? `${(s.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(s.size / 1024))} KB`}</span>
                  </label>
                ))}
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 ${source === LIVE ? 'border-aurora bg-aurora/10' : 'border-line'}`}>
                  <input type="radio" name="src" className="accent-[var(--accent)]" checked={source === LIVE} onChange={() => setSource(LIVE)} />
                  <Trash2 className="size-4 text-aurora" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t('Deleted in the app')}</span>
                    <span className="block text-xs text-muted">{t('Every expense users deleted, kept on the server. No password needed.')}</span>
                  </span>
                </label>
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 ${source === '' ? 'border-aurora bg-aurora/10' : 'border-line'}`}>
                  <input type="radio" name="src" className="accent-[var(--accent)]" checked={source === ''} onChange={() => setSource('')} />
                  <FileUp className="size-4 text-aurora" />
                  <span className="flex-1 font-semibold">{t('Zip from the email')}</span>
                </label>
              </div>
              {source !== LIVE && source === '' && (
                <input type="file" accept=".zip,application/zip" className="block w-full text-xs" onChange={(e) => setUpload(e.target.files?.[0] ?? null)} />
              )}
              {source !== LIVE && <div className="relative">
                <Lock className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  type="password" autoComplete="current-password" className="field py-2 ps-9" placeholder={t('Backup password')}
                  value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && password && void open()}
                />
              </div>}
              <button onClick={() => void open()} disabled={(source !== LIVE && !password) || !!busy || (source === '' && !upload)} className="w-full rounded-2xl bg-aurora py-3 font-bold text-on-accent disabled:opacity-40">
                {t('Open backup')}
              </button>
              {backup && <p className="text-xs text-muted">{isLive ? t('Opened: deleted expenses of {n} accounts', { n: backup.users.length }) : t('Opened: backup of {date} · {n} accounts', { date: when(backup.createdAt), n: backup.users.length })}</p>}
            </div>

            {backup && (
              <>
                <SectionTitle>{t('2 · Account')}</SectionTitle>
                <div className={card}>
                  <div className="relative">
                    <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <input className="field py-2 ps-9" dir="auto" placeholder={t('Search by email or name')} value={query} onChange={(e) => setQuery(e.target.value)} />
                  </div>
                  <div className="max-h-72 space-y-1.5 overflow-y-auto">
                    {accounts.map((u) => (
                      <button
                        key={u.id} onClick={() => void pick(u.id)} disabled={!!busy}
                        className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-start ${userId === u.id ? 'border-aurora bg-aurora/10' : 'border-line'}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold" dir="auto">{u.name ?? u.email}</span>
                          <span className="block truncate text-xs text-muted" dir="ltr">{u.email}</span>
                        </span>
                        <span className="num shrink-0 text-xs text-muted">{isLive ? t('{n} deleted', { n: u.expenses }) : t('{n} expenses', { n: u.expenses })}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {plan && account && (
              <>
                <SectionTitle>{t('3 · Restore')}</SectionTitle>
                <div className={card}>
                  <div className="text-xs text-muted">{isLive ? t('Deleted expenses of') : t('From the backup of')} <b className="text-ink" dir="ltr">{account.email}</b></div>
                  <label className="block space-y-1">
                    <span className="text-xs text-muted">{t('Restore into')}</span>
                    <select className="field py-2" value={targetId ?? ''} disabled={!!busy} onChange={(e) => void pickTarget(e.target.value)} dir="ltr">
                      {targets.map((u) => (
                        <option key={u.id} value={u.id}>{u.email}{u.id === userId ? ` (${t('same account')})` : ''}</option>
                      ))}
                    </select>
                  </label>
                  {targetId && targetId !== userId && (
                    <p className="text-xs text-gold">{t('The data goes into another account. It is added next to what that account has; nothing there is changed.')}</p>
                  )}
                  {plan.records.length === 0 ? (
                    <div className="flex items-center gap-2 text-[#30D158]"><CheckCircle2 className="size-5" />{t('Everything in this backup is already in the account. Nothing to restore.')}</div>
                  ) : (
                    <ul className="space-y-1">
                      <li>{t('Expenses to bring back')}: <b className="num">{plan.expenses}</b></li>
                      {plan.destinations > 0 && <li>{t('Destinations')}: <b className="num">{plan.destinations}</b></li>}
                      {plan.settlements > 0 && <li>{t('Settlements')}: <b className="num">{plan.settlements}</b></li>}
                      {plan.people > 0 && <li>{t('Travel partners')}: <b className="num">{plan.people}</b></li>}
                      {plan.categories > 0 && <li>{t('Custom categories')}: <b className="num">{plan.categories}</b></li>}
                    </ul>
                  )}
                  {plan.skipped > 0 && <p className="text-xs text-muted">{t('{n} expenses are already in the account and will not be added again.', { n: plan.skipped })}</p>}
                  {plan.missingPhotos > 0 && <p className="text-xs text-gold">{t('{n} expenses come back without their receipt photo (left out of this backup).', { n: plan.missingPhotos })}</p>}
                  {plan.records.length > 0 && (
                    <>
                      <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs text-muted">
                        {plan.records.filter((r) => r.kind === 'expense').map((r) => {
                          const e = r.data as Expense
                          return <li key={r.id} className="flex gap-2"><span className="num">{e.date}</span><span className="flex-1 truncate" dir="auto">{e.title}</span><span className="num">{e.amount} {e.currency}</span></li>
                        })}
                      </ul>
                      <button onClick={() => void restore()} disabled={!!busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-aurora py-3 font-bold text-on-accent disabled:opacity-40">
                        <ArchiveRestore className="size-5" />{t('Restore to this account')}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}

            {busy && <div className="mt-4 flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" />{busy}</div>}
            {error && <div className="mt-4 rounded-xl bg-coral/15 p-3 text-sm font-semibold text-coral">{error}</div>}
            {done && <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#30D158]/15 p-3 text-sm font-semibold text-[#30D158]"><CheckCircle2 className="size-5 shrink-0" />{done}</div>}

            <SectionTitle>{t('Backups')}</SectionTitle>
            <button onClick={() => void backupNowClick()} disabled={!!busy} className="card flex w-full items-center gap-3 p-4 text-start disabled:opacity-50">
              <span className="grid size-10 place-items-center rounded-xl bg-aurora/15 text-aurora"><Cloud className="size-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">{t('Back up now')}</span>
                <span className="block text-xs text-muted">{t('A copy is saved in Supabase automatically every day; the email comes on Sundays')}</span>
              </span>
            </button>
          </>
        )}
      </div>
    </>
  )
}
