import type { SyncRecord } from '../types'

const DB_NAME = 'nomadpay'
const VERSION = 1
const RECORDS = 'records'
const OUTBOX = 'outbox'
const META = 'meta'

export interface OutboxEntry {
  id: string
  updatedAt: number
}

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(RECORDS)) db.createObjectStore(RECORDS, { keyPath: 'id' })
        if (!db.objectStoreNames.contains(OUTBOX)) db.createObjectStore(OUTBOX, { keyPath: 'id' })
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('Could not open IndexedDB'))
    })
  }
  return dbPromise
}

function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'))
  })
}

export async function getAllRecords(): Promise<SyncRecord[]> {
  const db = await open()
  return request(db.transaction(RECORDS, 'readonly').objectStore(RECORDS).getAll() as IDBRequest<SyncRecord[]>)
}

export async function getRecords(ids: string[]): Promise<SyncRecord[]> {
  const db = await open()
  const store = db.transaction(RECORDS, 'readonly').objectStore(RECORDS)
  const out = await Promise.all(ids.map((id) => request(store.get(id) as IDBRequest<SyncRecord | undefined>)))
  return out.filter((r): r is SyncRecord => !!r)
}

/** Writes records; when `queue` is true they are also added to the sync outbox in the same transaction. */
export async function putRecords(records: SyncRecord[], queue: boolean) {
  if (!records.length) return
  const db = await open()
  const tx = db.transaction([RECORDS, OUTBOX], 'readwrite')
  const rs = tx.objectStore(RECORDS)
  const os = tx.objectStore(OUTBOX)
  for (const r of records) {
    rs.put(r)
    if (queue) os.put({ id: r.id, updatedAt: r.updatedAt } satisfies OutboxEntry)
  }
  await done(tx)
}

export async function getOutbox(): Promise<OutboxEntry[]> {
  const db = await open()
  return request(db.transaction(OUTBOX, 'readonly').objectStore(OUTBOX).getAll() as IDBRequest<OutboxEntry[]>)
}

/** Removes outbox entries that were sent, unless the record changed again while syncing. */
export async function ackOutbox(sent: OutboxEntry[]) {
  const db = await open()
  const sentMap = new Map(sent.map((s) => [s.id, s.updatedAt]))
  const tx = db.transaction(OUTBOX, 'readwrite')
  const os = tx.objectStore(OUTBOX)
  const req = os.getAll() as IDBRequest<OutboxEntry[]>
  req.onsuccess = () => {
    for (const cur of req.result) {
      const at = sentMap.get(cur.id)
      if (at !== undefined && cur.updatedAt <= at) os.delete(cur.id)
    }
  }
  await done(tx)
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await open()
  return request(db.transaction(META, 'readonly').objectStore(META).get(key) as IDBRequest<T | undefined>)
}

export async function setMeta(key: string, value: unknown) {
  const db = await open()
  const tx = db.transaction(META, 'readwrite')
  tx.objectStore(META).put(value, key)
  await done(tx)
}

export async function clearData() {
  const db = await open()
  const tx = db.transaction([RECORDS, OUTBOX], 'readwrite')
  tx.objectStore(RECORDS).clear()
  tx.objectStore(OUTBOX).clear()
  await done(tx)
}
