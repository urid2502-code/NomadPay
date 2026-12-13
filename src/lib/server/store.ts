import 'server-only'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { RecordKind, SyncRecord } from '../types'

export interface StoredRecord extends SyncRecord {
  serverTs: number
}

export interface RecordStore {
  name: 'supabase' | 'file'
  /** Last-write-wins upsert by `updatedAt`. Returns the records that were accepted. */
  upsert(records: SyncRecord[]): Promise<StoredRecord[]>
  changesSince(since: number): Promise<StoredRecord[]>
  list(kind: RecordKind): Promise<StoredRecord[]>
  getById(id: string): Promise<StoredRecord | null>
}

let lastTs = 0
/** Strictly increasing server timestamp so pull cursors never skip a write. */
function nextServerTs() {
  lastTs = Math.max(Date.now(), lastTs + 1)
  return lastTs
}

// ---------- File store (local dev / single-server deployments) ----------

const STORE_FILE = path.join(process.cwd(), '.data', 'store.json')
let fileQueue: Promise<unknown> = Promise.resolve()

async function readFileStore(): Promise<Record<string, StoredRecord>> {
  try {
    return JSON.parse(await fs.readFile(STORE_FILE, 'utf8'))
  } catch {
    return {}
  }
}

const fileStore: RecordStore = {
  name: 'file',
  upsert(records) {
    const run = fileQueue.then(async () => {
      const db = await readFileStore()
      const accepted: StoredRecord[] = []
      for (const r of records) {
        const existing = db[r.id]
        if (existing && existing.updatedAt > r.updatedAt) continue
        const stored = { ...r, serverTs: nextServerTs() }
        db[r.id] = stored
        accepted.push(stored)
      }
      if (accepted.length) {
        await fs.mkdir(path.dirname(STORE_FILE), { recursive: true })
        const tmp = `${STORE_FILE}.tmp`
        await fs.writeFile(tmp, JSON.stringify(db))
        await fs.rename(tmp, STORE_FILE)
      }
      return accepted
    })
    fileQueue = run.catch(() => undefined)
    return run
  },
  async changesSince(since) {
    await fileQueue
    return Object.values(await readFileStore()).filter((r) => r.serverTs > since).sort((a, b) => a.serverTs - b.serverTs)
  },
  async list(kind) {
    await fileQueue
    return Object.values(await readFileStore()).filter((r) => r.kind === kind && !r.deleted)
  },
  async getById(id) {
    await fileQueue
    return (await readFileStore())[id] ?? null
  },
}

// ---------- Supabase store (PostgREST over fetch, service-role key, server only) ----------

interface Row {
  id: string
  kind: RecordKind
  data: SyncRecord['data']
  updated_at: number
  deleted: boolean
  server_ts: number
}

const toRecord = (r: Row): StoredRecord => ({
  id: r.id, kind: r.kind, data: r.data, updatedAt: Number(r.updated_at), deleted: r.deleted, serverTs: Number(r.server_ts),
})

function supabaseStore(url: string, key: string): RecordStore {
  const endpoint = `${url.replace(/\/$/, '')}/rest/v1/nomadpay_records`
  // Legacy service_role keys are JWTs (eyJ…) and go in both headers; new `sb_secret_…` keys are not JWTs,
  // so they are sent only as `apikey` and the gateway authorises the request as service_role.
  const headers: Record<string, string> = key.startsWith('eyJ')
    ? { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
    : { apikey: key, 'Content-Type': 'application/json' }
  const get = async (query: string) => {
    const res = await fetch(`${endpoint}?${query}`, { headers, cache: 'no-store' })
    if (!res.ok) throw new Error(`Supabase read failed: ${res.status} ${await res.text()}`)
    return ((await res.json()) as Row[]).map(toRecord)
  }
  return {
    name: 'supabase',
    async upsert(records) {
      if (!records.length) return []
      const ids = records.map((r) => `"${r.id.replace(/"/g, '')}"`).join(',')
      const existing = new Map((await get(`select=id,updated_at,kind,data,deleted,server_ts&id=in.(${ids})`)).map((r) => [r.id, r]))
      const rows: Row[] = records
        .filter((r) => (existing.get(r.id)?.updatedAt ?? -1) <= r.updatedAt)
        .map((r) => ({ id: r.id, kind: r.kind, data: r.data, updated_at: r.updatedAt, deleted: !!r.deleted, server_ts: nextServerTs() }))
      if (!rows.length) return []
      const res = await fetch(`${endpoint}?on_conflict=id`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(rows),
      })
      if (!res.ok) throw new Error(`Supabase write failed: ${res.status} ${await res.text()}`)
      return ((await res.json()) as Row[]).map(toRecord)
    },
    changesSince: (since) => get(`select=*&server_ts=gt.${since}&order=server_ts.asc&limit=5000`),
    list: (kind) => get(`select=*&kind=eq.${kind}&deleted=eq.false`),
    getById: async (id) => (await get(`select=*&id=eq.${encodeURIComponent(id)}`))[0] ?? null,
  }
}

export function getStore(): RecordStore {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && key ? supabaseStore(url, key) : fileStore
}
