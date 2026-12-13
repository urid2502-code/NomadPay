// NomadPay backend as a single Supabase Edge Function (Deno).
// Routes (all under /functions/v1/nomadpay):
//   GET  /me          signed-in user + their personal Shortcut key (created on first call)          [Supabase session]
//   POST /sync        push local changes (last-write-wins) + pull changes since a cursor               [Supabase session]
//   GET  /sync        status                                                                            [Supabase session]
//   POST /apple-pay   iOS Shortcuts target: Wallet automation or Lock Screen quick add               [personal key]
//   GET  /rates       daily USD-based exchange rates (public)
//
// Every record belongs to a Supabase Auth user (Google sign-in). iOS Shortcuts can't sign in, so each user also
// gets a personal key (nomadpay_tokens) that only allows adding expenses.
//
// Secrets: NOMADPAY_SERVICE_KEY (sb_secret_… or service_role JWT), optional NOMADPAY_OWNER_EMAIL + NOMADPAY_API_TOKEN:
// the owner's first sign-in adopts data stored before accounts existed and keeps the old Shortcut key working.
// SUPABASE_URL / SUPABASE_ANON_KEY are injected by Supabase. Deploy with verify_jwt = false.
// Bundled with esbuild (see scripts/deploy-function.mjs) so it can reuse src/lib.

import { buildApplePayExpense, type ApplePayPayload } from '../../../src/lib/applePay'
import { FALLBACK_RATES } from '../../../src/lib/currencies'
import type { Destination, HomeCurrency, RatesTable, RecordKind, SyncRecord, Trip } from '../../../src/lib/types'

declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (req: Request) => Response | Promise<Response>): void
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('NOMADPAY_SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? SERVICE_KEY
const LEGACY_TOKEN = Deno.env.get('NOMADPAY_API_TOKEN') ?? ''
const OWNER_EMAIL = (Deno.env.get('NOMADPAY_OWNER_EMAIL') ?? '').trim().toLowerCase()
const DEFAULT_HOME: HomeCurrency = Deno.env.get('NOMADPAY_DEFAULT_HOME_CURRENCY') === 'USD' ? 'USD' : 'ILS'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Api-Token, apikey, x-client-info',
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS, ...extra } })

const unauthorized = (error: string) => json({ ok: false, error }, 401)

// ---------- PostgREST helpers ----------

const REST = `${SUPABASE_URL}/rest/v1`
const dbHeaders: Record<string, string> = SERVICE_KEY.startsWith('eyJ')
  ? { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' }
  : { apikey: SERVICE_KEY, 'Content-Type': 'application/json' }

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${REST}/${path}`, { ...init, headers: { ...dbHeaders, ...(init.headers as Record<string, string> | undefined) } })
  if (!res.ok) throw new Error(`DB ${init.method ?? 'GET'} failed: ${res.status} ${await res.text()}`)
  const text = await res.text()
  return (text ? JSON.parse(text) : null) as T
}

// ---------- auth ----------

interface User { id: string; email: string }

function bearer(req: Request) {
  const auth = req.headers.get('authorization')
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return null
}

const sessionCache = new Map<string, { user: User; until: number }>()

/** Validates a Supabase Auth access token (from Google sign-in). */
async function sessionUser(req: Request): Promise<User | null> {
  const jwt = bearer(req)
  if (!jwt || jwt.split('.').length !== 3) return null
  const hit = sessionCache.get(jwt)
  if (hit && hit.until > Date.now()) return hit.user
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}` } })
  if (!res.ok) return null
  const body = (await res.json()) as { id?: string; email?: string }
  if (!body.id) return null
  const user = { id: body.id, email: (body.email ?? '').toLowerCase() }
  if (sessionCache.size > 500) sessionCache.clear()
  sessionCache.set(jwt, { user, until: Date.now() + 60_000 })
  return user
}

const keyCache = new Map<string, { userId: string; until: number }>()

/** Resolves a personal Shortcut key to its owner. */
async function keyUser(req: Request): Promise<string | null> {
  const key = bearer(req) ?? req.headers.get('x-api-token') ?? new URL(req.url).searchParams.get('token')
  if (!key || key.length < 16 || key.length > 200) return null
  const hit = keyCache.get(key)
  if (hit && hit.until > Date.now()) return hit.userId
  const rows = await rest<{ user_id: string }[]>(`nomadpay_tokens?select=user_id&token=eq.${encodeURIComponent(key)}`)
  if (!rows[0]) return null
  keyCache.set(key, { userId: rows[0].user_id, until: Date.now() + 300_000 })
  return rows[0].user_id
}

function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Returns the user's Shortcut key, creating it (and adopting pre-account data for the owner) on first use. */
async function ensureAccount(user: User): Promise<string> {
  const existing = await rest<{ token: string }[]>(`nomadpay_tokens?select=token&user_id=eq.${user.id}`)
  if (existing[0]) return existing[0].token
  const isOwner = !!OWNER_EMAIL && user.email === OWNER_EMAIL
  if (isOwner) {
    // Data synced before sign-in existed has no user; it belongs to the owner.
    await rest(`nomadpay_records?user_id=is.null`, { method: 'PATCH', body: JSON.stringify({ user_id: user.id }), headers: { Prefer: 'return=minimal' } })
  }
  const token = isOwner && LEGACY_TOKEN ? LEGACY_TOKEN : randomKey()
  await rest('nomadpay_tokens?on_conflict=user_id', {
    method: 'POST',
    body: JSON.stringify({ token, user_id: user.id, email: user.email }),
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
  })
  const saved = await rest<{ token: string }[]>(`nomadpay_tokens?select=token&user_id=eq.${user.id}`)
  return saved[0]?.token ?? token
}

// ---------- record store ----------

interface Row {
  user_id: string
  id: string
  kind: RecordKind
  data: SyncRecord['data']
  updated_at: number
  deleted: boolean
  server_ts: number
}
interface StoredRecord extends SyncRecord { serverTs: number }

const toRecord = (r: Row): StoredRecord => ({
  id: r.id, kind: r.kind, data: r.data, updatedAt: Number(r.updated_at), deleted: r.deleted, serverTs: Number(r.server_ts),
})

let lastTs = 0
const nextServerTs = () => (lastTs = Math.max(Date.now(), lastTs + 1))

async function select(userId: string, query: string): Promise<StoredRecord[]> {
  return (await rest<Row[]>(`nomadpay_records?user_id=eq.${userId}&${query}`)).map(toRecord)
}

async function upsert(userId: string, records: SyncRecord[]): Promise<number> {
  if (!records.length) return 0
  const existing = new Map<string, StoredRecord>()
  for (let i = 0; i < records.length; i += 150) {
    const ids = records.slice(i, i + 150).map((r) => `"${encodeURIComponent(r.id.replace(/"/g, ''))}"`).join(',')
    for (const r of await select(userId, `select=id,updated_at,kind,data,deleted,server_ts&id=in.(${ids})`)) existing.set(r.id, r)
  }
  const rows: Row[] = records
    .filter((r) => (existing.get(r.id)?.updatedAt ?? -1) <= r.updatedAt)
    .map((r) => ({ user_id: userId, id: r.id, kind: r.kind, data: r.data, updated_at: r.updatedAt, deleted: !!r.deleted, server_ts: nextServerTs() }))
  if (!rows.length) return 0
  await rest('nomadpay_records?on_conflict=user_id,id', {
    method: 'POST',
    body: JSON.stringify(rows),
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  })
  return rows.length
}

// ---------- rates ----------

let ratesMemo: RatesTable | null = null
async function getRates(): Promise<RatesTable> {
  if (ratesMemo && Date.now() - ratesMemo.fetchedAt < 6 * 3600_000) return ratesMemo
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD')
    const body = (await res.json()) as { result?: string; rates?: Record<string, number> }
    if (body.result !== 'success' || !body.rates) throw new Error('rates')
    ratesMemo = { base: 'USD', rates: { ...FALLBACK_RATES, ...body.rates }, fetchedAt: Date.now(), source: 'live' }
    return ratesMemo
  } catch {
    return ratesMemo ?? { base: 'USD', rates: { ...FALLBACK_RATES }, fetchedAt: Date.now(), source: 'fallback' }
  }
}

// ---------- handlers ----------

const KINDS: RecordKind[] = ['trip', 'destination', 'expense', 'settlement']
const validRecord = (r: unknown): r is SyncRecord => {
  const x = r as SyncRecord
  return !!x && typeof x.id === 'string' && x.id.length <= 120 && KINDS.includes(x.kind)
    && typeof x.updatedAt === 'number' && typeof x.data === 'object' && x.data !== null
    && (x.data as { id?: string }).id === x.id && JSON.stringify(x.data).length <= 1_500_000
}

// Writes from parallel function instances can land slightly out of server_ts order; re-reading a short
// overlap window makes sure no change is skipped (clients ignore records they already have).
const PULL_OVERLAP_MS = 15_000

async function handleMe(req: Request) {
  const user = await sessionUser(req)
  if (!user) return unauthorized('Please sign in')
  return json({ ok: true, user, hookToken: await ensureAccount(user) })
}

async function handleSync(req: Request) {
  const user = await sessionUser(req)
  if (!user) return unauthorized('Please sign in')
  if (req.method === 'GET') return json({ ok: true, store: 'supabase-edge', user })
  const body = (await req.json().catch(() => null)) as { since?: number; changes?: unknown[] } | null
  if (!body) return json({ ok: false, error: 'Invalid JSON' }, 400)
  const changes = Array.isArray(body.changes) ? body.changes.filter(validRecord) : []
  const since = Number.isFinite(body.since) ? Number(body.since) : 0
  await upsert(user.id, changes)
  const pulled = await select(user.id, `select=*&server_ts=gt.${Math.max(0, since - PULL_OVERLAP_MS)}&order=server_ts.asc&limit=5000`)
  const cursor = pulled.reduce((m, r) => Math.max(m, r.serverTs), since)
  return json({ cursor, changes: pulled.map(({ serverTs: _s, ...r }) => r) })
}

async function readPayload(req: Request): Promise<ApplePayPayload | null> {
  const type = req.headers.get('content-type') ?? ''
  try {
    if (type.includes('application/x-www-form-urlencoded') || type.includes('multipart/form-data')) {
      return Object.fromEntries((await req.formData()).entries()) as ApplePayPayload
    }
    const text = await req.text()
    return text ? (JSON.parse(text) as ApplePayPayload) : (Object.fromEntries(new URL(req.url).searchParams) as ApplePayPayload)
  } catch {
    return null
  }
}

async function handleApplePay(req: Request) {
  if (req.method === 'GET') return json({ ok: true, usage: 'POST JSON { amount, currency, merchant, card_name, timestamp, category?, payment_method? } with "Authorization: Bearer <personal key>"' })
  const userId = await keyUser(req)
  if (!userId) return unauthorized('Missing or invalid personal key')
  const payload = await readPayload(req)
  if (!payload) return json({ ok: false, error: 'Body must be JSON or form data' }, 400)
  const [trips, dests, rates] = await Promise.all([
    select(userId, 'select=*&kind=eq.trip&deleted=eq.false'),
    select(userId, 'select=*&kind=eq.destination&deleted=eq.false'),
    getRates(),
  ])
  const result = buildApplePayExpense(payload, {
    trip: (trips[0]?.data as Trip | undefined) ?? null,
    destinations: dests.map((r) => r.data as Destination),
    rates,
    defaultHome: DEFAULT_HOME,
  })
  if (!result.ok) return json({ ok: false, error: result.error }, result.status)
  const existing = await select(userId, `select=*&id=eq.${encodeURIComponent(result.expense.id)}`)
  if (existing[0] && !existing[0].deleted) return json({ ok: true, duplicate: true, message: 'Already logged ✓', expense: existing[0].data })
  await upsert(userId, [{ id: result.expense.id, kind: 'expense', updatedAt: result.expense.updatedAt, data: result.expense }])
  return json({ ok: true, duplicate: false, message: result.message, expense: result.expense }, 201)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  const path = new URL(req.url).pathname.replace(/\/+$/, '')
  try {
    if (path.endsWith('/me')) return await handleMe(req)
    if (path.endsWith('/sync')) return await handleSync(req)
    if (path.endsWith('/apple-pay')) return await handleApplePay(req)
    if (path.endsWith('/rates')) return json(await getRates(), 200, { 'Cache-Control': 'public, max-age=3600' })
    return json({ ok: true, service: 'nomadpay', routes: ['/me', '/sync', '/apple-pay', '/rates'] })
  } catch (err) {
    return json({ ok: false, error: (err as Error).message }, 502)
  }
})
