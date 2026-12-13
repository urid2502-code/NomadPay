import { isAuthorized, unauthorized } from '@/lib/server/auth'
import { getStore } from '@/lib/server/store'
import type { RecordKind, SyncRecord, SyncRequest, SyncResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

const KINDS: RecordKind[] = ['trip', 'destination', 'expense', 'settlement']
const MAX_RECORD_BYTES = 1_500_000

function valid(r: unknown): r is SyncRecord {
  const x = r as SyncRecord
  return !!x && typeof x.id === 'string' && x.id.length <= 120 && KINDS.includes(x.kind)
    && typeof x.updatedAt === 'number' && typeof x.data === 'object' && x.data !== null
    && (x.data as { id?: string }).id === x.id && JSON.stringify(x.data).length <= MAX_RECORD_BYTES
}

/** Push local changes (LWW by updatedAt) and pull everything changed on the server since `since`. */
export async function POST(req: Request) {
  if (!(await isAuthorized(req))) return unauthorized()
  let body: SyncRequest
  try {
    body = (await req.json()) as SyncRequest
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 })
  }
  const changes = Array.isArray(body.changes) ? body.changes.filter(valid) : []
  const since = Number.isFinite(body.since) ? body.since : 0

  const store = getStore()
  try {
    await store.upsert(changes)
    const pulled = await store.changesSince(since)
    const cursor = pulled.reduce((m, r) => Math.max(m, r.serverTs), since)
    const res: SyncResponse = { cursor, changes: pulled.map(({ serverTs: _s, ...r }) => r) }
    return Response.json(res)
  } catch (err) {
    return Response.json({ ok: false, error: (err as Error).message }, { status: 502 })
  }
}

export async function GET(req: Request) {
  if (!(await isAuthorized(req))) return unauthorized()
  return Response.json({ ok: true, store: getStore().name })
}
