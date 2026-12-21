import { mergeLocalIntoCloud } from './mergeLocal'
import type { Expense, RecordKind, Settlement, SyncRecord, Trip } from './types'

/** One row of the weekly backup file (nomadpay_records as stored on the server). */
export interface BackupRow {
  user_id: string
  id: string
  kind: RecordKind
  data: SyncRecord['data']
  updated_at: number | string
  deleted: boolean
}

export interface BackupUser { id: string; email: string; name: string | null }

export interface BackupFile {
  app: string
  createdAt: string
  note?: string
  users: BackupUser[]
  records: BackupRow[]
}

export interface RestorePlan {
  /** Records to write to the account. Never one that is live in the account now. */
  records: SyncRecord[]
  expenses: number
  settlements: number
  destinations: number
  /** People and custom categories added to the trip. */
  people: number
  categories: number
  /** Backup expenses left out because the account already has them (same id or same details). */
  skipped: number
  /** Receipt photos the backup did not include (too big for email); those expenses come back without a photo. */
  missingPhotos: number
}

const OMITTED_PHOTO = '[photo omitted]'

/** Ids of expenses whose receipt photo the backup left out. */
export function photosLeftOut(file: BackupFile, userId: string): Set<string> {
  return new Set(file.records.filter((r) => r.user_id === userId && (r.data as Expense).receipt === OMITTED_PHOTO).map((r) => r.id))
}

/** The backup rows of one user, as the app's sync records. Receipt placeholders are dropped. */
export function backupRecords(file: BackupFile, userId: string): SyncRecord[] {
  return file.records
    .filter((r) => r.user_id === userId)
    .map((r) => {
      let data = r.data
      if (r.kind === 'expense' && (data as Expense).receipt === OMITTED_PHOTO) {
        const { receipt: _r, ...rest } = data as Expense
        data = rest as Expense
      }
      return { id: r.id, kind: r.kind, data, updatedAt: Number(r.updated_at), deleted: r.deleted }
    })
}

const money = (n: number) => Math.round(n * 100)
const expenseKey = (e: Expense) => `${e.date}|${money(e.amount)}|${e.currency}|${e.title.trim().toLowerCase()}`
const settlementKey = (s: Settlement) => `${s.date}|${money(s.amount)}`

/**
 * What a restore would bring back for one account. `backup` is the account's records from the backup file,
 * `current` its records in the database now (tombstones included). Nothing live is overwritten: an expense or
 * settlement that is in the account now (same id, or same date, amount, currency and title) is skipped,
 * destinations of the same country are merged, people are matched by name, and the trip only gains entries.
 */
export function planRestore(backup: SyncRecord[], current: SyncRecord[], photosLeftOut: Set<string> = new Set()): RestorePlan {
  const now = Date.now()
  const liveNow = current.filter((r) => !r.deleted)
  const liveIds = new Set(liveNow.map((r) => r.id))
  const expenseKeys = new Set(liveNow.filter((r) => r.kind === 'expense').map((r) => expenseKey(r.data as Expense)))
  const settleKeys = new Set(liveNow.filter((r) => r.kind === 'settlement').map((r) => settlementKey(r.data as Settlement)))

  let skipped = 0
  const wanted = backup.filter((r) => {
    if (r.deleted) return false
    if (r.kind === 'expense') {
      const dup = liveIds.has(r.id) || expenseKeys.has(expenseKey(r.data as Expense))
      if (dup) skipped++
      return !dup
    }
    if (r.kind === 'settlement') return !liveIds.has(r.id) && !settleKeys.has(settlementKey(r.data as Settlement))
    return true
  })

  const hasTrip = liveNow.some((r) => r.kind === 'trip')
  let records: SyncRecord[]
  let tripBefore: Trip | undefined
  if (hasTrip) {
    // The account still has a trip: add to it the way a phone's offline data is added at sign-in.
    tripBefore = liveNow.find((r) => r.kind === 'trip')!.data as Trip
    records = mergeLocalIntoCloud(wanted, liveNow).records
  } else {
    // Nothing (or only leftovers) in the account: bring the backup back as it was.
    records = wanted
      .filter((r) => !liveIds.has(r.id))
      .map((r) => ({ ...r, deleted: false, updatedAt: now, data: { ...r.data, updatedAt: now } as SyncRecord['data'] }))
  }

  const count = (k: RecordKind) => records.filter((r) => r.kind === k).length
  const tripAfter = records.find((r) => r.kind === 'trip')?.data as Trip | undefined
  // "You" is in every trip; only partners count.
  const people = tripAfter ? tripAfter.people.length - (tripBefore?.people.length ?? (hasTrip ? tripAfter.people.length : 1)) : 0
  const categories = tripAfter
    ? (tripAfter.customCategories ?? []).length - (tripBefore?.customCategories ?? (hasTrip ? tripAfter.customCategories ?? [] : [])).length
    : 0
  const missingPhotos = records.filter((r) => photosLeftOut.has(r.id)).length
  return {
    records,
    expenses: count('expense'),
    settlements: count('settlement'),
    destinations: count('destination'),
    people: Math.max(0, people),
    categories: Math.max(0, categories),
    skipped,
    missingPhotos,
  }
}
