'use client'

import { SUPABASE_URL } from '../config'
import type { BackupFile } from '../restore'
import type { SyncRecord } from '../types'
import { supabase } from './auth'

const URL_ = `${SUPABASE_URL}/functions/v1/nomadpay-backup`

async function call(body: object): Promise<Response> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Please sign in')
  const res = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(err?.error ?? `Error ${res.status}`)
  }
  return res
}

/** Whether the signed-in account is the app owner (cached for this browser session). */
export async function isOwner(): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  const key = `np-owner:${data.session?.user.id ?? ''}`
  const cached = sessionStorage.getItem(key)
  if (cached) return cached === '1'
  const { owner } = (await (await call({ action: 'whoami' })).json()) as { owner: boolean }
  sessionStorage.setItem(key, owner ? '1' : '0')
  return owner
}

export interface Snapshot { name: string; size: number; createdAt: string }

export const listSnapshots = async () => ((await (await call({ action: 'snapshots' })).json()) as { snapshots: Snapshot[] }).snapshots
export const downloadSnapshot = async (name: string) => (await call({ action: 'snapshot', name })).blob()
export const listUsers = async () =>
  ((await (await call({ action: 'users' })).json()) as { users: { id: string; email: string; name: string | null }[] }).users
export const currentRecords = async (userId: string) =>
  ((await (await call({ action: 'current', userId })).json()) as { records: SyncRecord[] }).records
export const restoreRecords = async (userId: string, records: SyncRecord[]) =>
  (await (await call({ action: 'restore', userId, records })).json()) as { written: number; kept: number }
export const backupNow = async () => ((await (await call({ action: 'backup_now' })).json()) as { info: string }).info

/** Opens a backup zip (from the email or from Storage) with the backup password, in this browser only. */
export async function openBackup(zip: Blob, password: string): Promise<BackupFile> {
  const { BlobReader, TextWriter, ZipReader, configure } = await import('@zip.js/zip.js')
  configure({ useWebWorkers: false })
  const reader = new ZipReader(new BlobReader(zip), { password })
  try {
    const entry = (await reader.getEntries()).find((e) => e.filename.endsWith('.json') && !e.directory)
    if (!entry || entry.directory) throw new Error('No backup file inside this zip')
    let text: string
    try {
      text = await entry.getData(new TextWriter())
    } catch {
      throw new Error('Wrong password')
    }
    const file = JSON.parse(text) as BackupFile
    if (file.app !== 'NomadPay' || !Array.isArray(file.records)) throw new Error('This is not a NomadPay backup')
    return file
  } finally {
    await reader.close()
  }
}
