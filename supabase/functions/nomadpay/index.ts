// NomadPay backend as a single Supabase Edge Function (Deno).
// Routes (all under /functions/v1/nomadpay):
//   POST /sync        push local changes (last-write-wins) + pull changes since a cursor   [Bearer token]
//   GET  /sync        status                                                                [Bearer token]
//   POST /apple-pay   iOS Shortcuts "Transaction" automation target                         [Bearer / X-Api-Token / ?token=]
//   GET  /rates       daily USD-based exchange rates (public)
//
// Secrets: NOMADPAY_API_TOKEN, NOMADPAY_SERVICE_KEY (sb_secret_… or service_role JWT).
// SUPABASE_URL is injected by Supabase. Deploy with verify_jwt = false (we use our own token).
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
const API_TOKEN = Deno.env.get('NOMADPAY_API_TOKEN') ?? ''
const DEFAULT_HOME: HomeCurrency = Deno.env.get('NOMADPAY_DEFAULT_HOME_CURRENCY') === 'USD' ? 'USD' : 'ILS'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Api-Token, apikey, x-client-info',
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS, ...extra } })

// ---------- auth ----------

function tokenOf(req: Request) {
  const auth = req.headers.get('authorization')
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return req.headers.get('x-api-token') ?? new URL(req.url).searchParams.get('token')
}

function authorized(req: Request) {
  const given = tokenOf(req)
  if (!API_TOKEN || !given || given.length !== API_TOKEN.length) return false
  let diff = 0
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ API_TOKEN.charCodeAt(i)
  return diff === 0
}

// ---------- record store (PostgREST) ----------

interface Row {
  id: string
  kind: RecordKind
  data: SyncRecord['data']
  updated_at: number
  deleted: boolean
  server_ts: number
}
interface StoredRecord extends SyncRecord { serverTs: number }

const TABLE = `${SUPABASE_URL}/rest/v1/nomadpay_records`
const dbHeaders: Record<string, string> = SERVICE_KEY.startsWith('eyJ')
  ? { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' }
  : { apikey: SERVICE_KEY, 'Content-Type': 'application/json' }

const toRecord = (r: Row): StoredRecord => ({
  id: r.id, kind: r.kind, data: r.data, updatedAt: Number(r.updated_at), deleted: r.deleted, serverTs: Number(r.server_ts),
})

let lastTs = 0
const nextServerTs = () => (lastTs = Math.max(Date.now(), lastTs + 1))

async function select(query: string): Promise<StoredRecord[]> {
  const res = await fetch(`${TABLE}?${query}`, { headers: dbHeaders })
  if (!res.ok) throw new Error(`DB read failed: ${res.status} ${await res.text()}`)
  return ((await res.json()) as Row[]).map(toRecord)
}

async function upsert(records: SyncRecord[]): Promise<number> {
  if (!records.length) return 0
  const ids = records.map((r) => `"${r.id.replace(/"/g, '')}"`).join(',')
  const existing = new Map((await select(`select=id,updated_at,kind,data,deleted,server_ts&id=in.(${ids})`)).map((r) => [r.id, r]))
  const rows: Row[] = records
    .filter((r) => (existing.get(r.id)?.updatedAt ?? -1) <= r.updatedAt)
    .map((r) => ({ id: r.id, kind: r.kind, data: r.data, updated_at: r.updatedAt, deleted: !!r.deleted, server_ts: nextServerTs() }))
  if (!rows.length) return 0
  const res = await fetch(`${TABLE}?on_conflict=id`, {
    method: 'POST',
    headers: { ...dbHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  })
  if (!res.ok) throw new Error(`DB write failed: ${res.status} ${await res.text()}`)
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

async function handleSync(req: Request) {
  if (!authorized(req)) return json({ ok: false, error: 'Missing or invalid API token' }, 401)
  if (req.method === 'GET') return json({ ok: true, store: 'supabase-edge' })
  const body = (await req.json().catch(() => null)) as { since?: number; changes?: unknown[] } | null
  if (!body) return json({ ok: false, error: 'Invalid JSON' }, 400)
  const changes = Array.isArray(body.changes) ? body.changes.filter(validRecord) : []
  const since = Number.isFinite(body.since) ? Number(body.since) : 0
  await upsert(changes)
  const pulled = await select(`select=*&server_ts=gt.${Math.max(0, since - PULL_OVERLAP_MS)}&order=server_ts.asc&limit=5000`)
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
  if (req.method === 'GET') return json({ ok: true, usage: 'POST JSON { amount, currency, merchant, card_name, timestamp } with "Authorization: Bearer <token>"' })
  if (!authorized(req)) return json({ ok: false, error: 'Missing or invalid API token' }, 401)
  const payload = await readPayload(req)
  if (!payload) return json({ ok: false, error: 'Body must be JSON or form data' }, 400)
  const [trips, dests, rates] = await Promise.all([
    select('select=*&kind=eq.trip&deleted=eq.false'),
    select('select=*&kind=eq.destination&deleted=eq.false'),
    getRates(),
  ])
  const result = buildApplePayExpense(payload, {
    trip: (trips[0]?.data as Trip | undefined) ?? null,
    destinations: dests.map((r) => r.data as Destination),
    rates,
    defaultHome: DEFAULT_HOME,
  })
  if (!result.ok) return json({ ok: false, error: result.error }, result.status)
  const existing = await select(`select=*&id=eq.${encodeURIComponent(result.expense.id)}`)
  if (existing[0] && !existing[0].deleted) return json({ ok: true, duplicate: true, message: 'Already logged ✓', expense: existing[0].data })
  await upsert([{ id: result.expense.id, kind: 'expense', updatedAt: result.expense.updatedAt, data: result.expense }])
  return json({ ok: true, duplicate: false, message: result.message, expense: result.expense }, 201)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  const path = new URL(req.url).pathname.replace(/\/+$/, '')
  try {
    if (path.endsWith('/sync')) return await handleSync(req)
    if (path.endsWith('/apple-pay')) return await handleApplePay(req)
    if (path.endsWith('/rates')) return json(await getRates(), 200, { 'Cache-Control': 'public, max-age=3600' })
    return json({ ok: true, service: 'nomadpay', routes: ['/sync', '/apple-pay', '/rates'] })
  } catch (err) {
    return json({ ok: false, error: (err as Error).message }, 502)
  }
})
