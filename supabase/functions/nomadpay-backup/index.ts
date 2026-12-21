// NomadPay backup: every day an encrypted (AES-256 zip) copy of every user's synced data, receipt photos included,
// is kept in the private Storage bucket "nomadpay-backups" (newest KEEP_SNAPSHOTS); once a week it is also emailed
// to the owner.
//
//   POST /functions/v1/nomadpay-backup   header x-backup-key: <key from Vault>   body {email: boolean}
//   (called by pg_cron: daily with email false, Sundays with email true; see supabase/backup.sql)
//
// Owner API for the in-app restore page (/admin), signed in with Google as the owner (NOMADPAY_OWNER_EMAIL, or else
// NOMADPAY_BACKUP_EMAIL):
//   POST {action:'whoami'}                     → { owner }
//   POST {action:'snapshots'}                  → the zips kept in Storage
//   POST {action:'snapshot', name}             → one zip (still encrypted: the browser decrypts it with the password)
//   POST {action:'users'}                      → every account now (id, email, name)
//   POST {action:'current', userId}            → that account's records now (deleted ones included)
//   POST {action:'restore', userId, records}   → writes records back. A record that is live in the account is never
//                                                overwritten; the trip only gains people and categories.
//   POST {action:'backup_now'}                 → saves a copy in Storage now (no email)
//
// Self-contained Deno function (no shared src/lib), deployed with verify_jwt = false: it checks x-backup-key itself
// against the random key kept in Supabase Vault, which only the database and the service role can read.
//
// Secrets (Edge Function secrets, set in the Supabase dashboard):
//   RESEND_API_KEY            Resend API key (resend.com). Without a verified domain Resend only delivers to the
//                             address the Resend account was opened with, which is exactly the owner.
//   NOMADPAY_BACKUP_EMAIL     where the backup goes (the owner)
//   NOMADPAY_BACKUP_PASSWORD  password of the zip (NOMAD_BACKUP_PASSWORD also accepted). The backup is never sent unencrypted.
//   NOMADPAY_SERVICE_KEY or SUPABASE_SERVICE_ROLE_KEY (already set for the main function)

import { BlobWriter, configure, TextReader, ZipWriter } from 'npm:@zip.js/zip.js@2'

declare const Deno: {
  env: { get(name: string): string | undefined; toObject(): Record<string, string> }
  serve(handler: (req: Request) => Response | Promise<Response>): void
}

configure({ useWebWorkers: false })

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('NOMADPAY_SERVICE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const TO = (Deno.env.get('NOMADPAY_BACKUP_EMAIL') ?? '').trim()
const PASSWORD = Deno.env.get('NOMADPAY_BACKUP_PASSWORD') ?? Deno.env.get('NOMAD_BACKUP_PASSWORD') ?? ''
const FROM = Deno.env.get('NOMADPAY_BACKUP_FROM') ?? 'NomadPay Backup <onboarding@resend.dev>'
/** Receipts are photos inside the records; above this the backup would not fit in an email, so they are left out. */
const MAX_JSON_BYTES = 22 * 1024 * 1024
/** Storage keeps receipts as long as the zip stays under the bucket's 50 MB file limit. */
const MAX_STORED_JSON_BYTES = 45 * 1024 * 1024
const BUCKET = 'nomadpay-backups'
/** About three months of daily copies. */
const KEEP_SNAPSHOTS = 90
const OWNER = (Deno.env.get('NOMADPAY_OWNER_EMAIL') ?? TO).trim().toLowerCase()

const svc = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }

interface Row { user_id: string | null; id: string; kind: string; data: Record<string, unknown>; updated_at: number; deleted: boolean; server_ts: number }
interface AuthUser { id: string; email?: string; created_at?: string; last_sign_in_at?: string; user_metadata?: Record<string, unknown> }

async function rest<T>(path: string, init: RequestInit = {}, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...svc, 'Content-Type': 'application/json', ...headers } })
  const text = await res.text()
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`)
  return (text ? JSON.parse(text) : null) as T
}

/** Whole table, 1000 rows at a time (PostgREST's page limit). */
async function all<T>(table: string, order: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const page = await rest<T[]>(`${table}${table.includes('?') ? '&' : '?'}select=*&order=${order}`, {}, { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' })
    out.push(...page)
    if (page.length < 1000) return out
  }
}

async function users(): Promise<AuthUser[]> {
  const out: AuthUser[] = []
  for (let page = 1; ; page++) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: svc })
    if (!res.ok) throw new Error(`users: ${res.status} ${await res.text()}`)
    const body = (await res.json()) as { users: AuthUser[] }
    out.push(...body.users)
    if (body.users.length < 1000) return out
  }
}

const cell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function expensesCsv(rows: Row[], emailOf: Map<string, string>): string {
  const live = rows.filter((r) => !r.deleted)
  const key = (r: Row) => `${r.user_id}|${r.id}`
  const byKey = new Map(live.map((r) => [key(r), r]))
  const head = ['User', 'Trip', 'Date', 'Until', 'Title', 'Category', 'Amount', 'Currency', 'Home amount', 'Home currency', 'Destination', 'Payment', 'Notes']
  const lines = live
    .filter((r) => r.kind === 'expense')
    .sort((a, b) => String(a.user_id).localeCompare(String(b.user_id)) || String(a.data.date).localeCompare(String(b.data.date)))
    .map((r) => {
      const e = r.data
      const trip = byKey.get(`${r.user_id}|trip`)?.data
      const dest = e.destinationId ? byKey.get(`${r.user_id}|${e.destinationId}`)?.data : undefined
      return [
        emailOf.get(r.user_id ?? '') ?? r.user_id ?? '', trip?.name, e.date, e.spreadUntil, e.title, e.category, e.amount, e.currency,
        typeof e.homeAmount === 'number' ? e.homeAmount.toFixed(2) : '', trip?.homeCurrency, dest?.name, e.paymentMethod, e.notes,
      ].map(cell).join(',')
    })
  return '\uFEFF' + [head.join(','), ...lines].join('\r\n')
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

async function log(ok: boolean, info: string) {
  try {
    await rest('nomadpay_backup_log', { method: 'POST', body: JSON.stringify({ ok, info: info.slice(0, 2000) }) }, { Prefer: 'return=minimal' })
  } catch { /* logging must never hide the real result */ }
}

async function backup(sendEmail: boolean): Promise<string> {
  const missing = [['RESEND_API_KEY', sendEmail ? RESEND_KEY : 'x'], ['NOMADPAY_BACKUP_EMAIL', sendEmail ? TO : 'x'], ['NOMADPAY_BACKUP_PASSWORD', PASSWORD]].filter(([, v]) => !v).map(([n]) => n)
  if (missing.length) {
    // Names only (never values), to spot a typo in the dashboard.
    const similar = Object.keys(Deno.env.toObject()).filter((n) => /resend|backup|nomadpay/i.test(n) && !n.startsWith('NOMADPAY_SERVICE') && !n.startsWith('NOMADPAY_API') && !n.startsWith('NOMADPAY_OWNER') && !n.startsWith('NOMADPAY_DEFAULT'))
    throw new Error(`Missing secret: ${missing.join(', ')}. Similar names found: ${similar.join(', ') || 'none'}`)
  }

  const [records, people, invites, members] = await Promise.all([
    all<Row>('nomadpay_records', 'user_id.asc,id.asc'),
    users(),
    all<Record<string, unknown>>('nomadpay_invites', 'created_at.asc'),
    all<Record<string, unknown>>('nomadpay_group_members', 'joined_at.asc'),
  ])
  const emailOf = new Map(people.map((u) => [u.id, u.email ?? '']))
  const now = new Date()
  const day = now.toISOString().slice(0, 10)

  const build = (withReceipts: boolean) => JSON.stringify({
    app: 'NomadPay',
    createdAt: now.toISOString(),
    note: withReceipts ? 'Complete backup.' : 'Receipt photos left out (too large for email); everything else is complete.',
    users: people.map((u) => ({
      id: u.id, email: u.email, name: u.user_metadata?.full_name ?? u.user_metadata?.name ?? null, createdAt: u.created_at, lastSignInAt: u.last_sign_in_at,
    })),
    records: withReceipts ? records : records.map((r) => (r.data?.receipt ? { ...r, data: { ...r.data, receipt: '[photo omitted]' } } : r)),
    invites,
    groupMembers: members,
  })
  const complete = build(true)
  const size = new TextEncoder().encode(complete).length
  const withReceipts = size <= MAX_JSON_BYTES
  const csv = expensesCsv(records, emailOf)
  const makeZip = async (json: string) => {
    const zip = new ZipWriter(new BlobWriter('application/zip'), { password: PASSWORD, encryptionStrength: 3 })
    await zip.add(`nomadpay-backup-${day}.json`, new TextReader(json))
    await zip.add(`nomadpay-expenses-${day}.csv`, new TextReader(csv))
    return new Uint8Array(await (await zip.close()).arrayBuffer())
  }
  // The copy in Storage first, so it is kept even if the email fails.
  const stored = await makeZip(size <= MAX_STORED_JSON_BYTES ? complete : build(false))
  const snapshot = await keepSnapshot(stored, now)
  if (!sendEmail) return `stored ${snapshot} (${(stored.length / 1024 / 1024).toFixed(2)} MB)`
  const bytes = withReceipts ? stored : await makeZip(build(false))

  const live = records.filter((r) => !r.deleted)
  const count = (k: string) => live.filter((r) => r.kind === k).length
  const activeUsers = new Set(live.map((r) => r.user_id)).size
  const mb = (bytes.length / 1024 / 1024).toFixed(2)
  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Arial,sans-serif;font-size:15px;color:#111;line-height:1.5">
      <h2 style="margin:0 0 8px">NomadPay weekly backup · ${day}</h2>
      <p style="margin:0 0 12px">Attached: an encrypted copy of all NomadPay data (${mb} MB).</p>
      <table style="border-collapse:collapse">
        <tr><td style="padding:2px 16px 2px 0">Accounts</td><td><b>${people.length}</b> (${activeUsers} with data)</td></tr>
        <tr><td style="padding:2px 16px 2px 0">Trips</td><td><b>${count('trip')}</b></td></tr>
        <tr><td style="padding:2px 16px 2px 0">Destinations</td><td><b>${count('destination')}</b></td></tr>
        <tr><td style="padding:2px 16px 2px 0">Expenses</td><td><b>${count('expense')}</b></td></tr>
        <tr><td style="padding:2px 16px 2px 0">Settlements</td><td><b>${count('settlement')}</b></td></tr>
      </table>
      ${withReceipts ? '' : '<p style="color:#b45309">Receipt photos were left out this time: with them the backup is too large for an email.</p>'}
      <p style="margin:16px 0 0;color:#555;font-size:13px">The zip is protected with your backup password (AES-256).
      Open it with 7-Zip (Windows), Keka or The Unarchiver (Mac). Keep this email: it is a full copy you can restore from.
      A copy is also saved in Supabase every day; restore from NomadPay → Settings → Restore from backup.</p>
    </div>`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [TO],
      subject: `NomadPay backup · ${day} · ${count('expense')} expenses`,
      html,
      attachments: [{ filename: `nomadpay-backup-${day}.zip`, content: toBase64(bytes) }],
    }),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`Resend: ${res.status} ${text}`)
  return `sent ${mb} MB · ${people.length} accounts · ${count('expense')} expenses${withReceipts ? '' : ' · receipts omitted'} · stored ${snapshot}`
}

// ---------- Storage snapshots ----------

const storage = (path: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/storage/v1/${path}`, { ...init, headers: { ...svc, ...(init.headers ?? {}) } })

interface Snapshot { name: string; size: number; createdAt: string }

async function snapshots(): Promise<Snapshot[]> {
  const res = await storage(`object/list/${BUCKET}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: '', limit: 1000, sortBy: { column: 'name', order: 'desc' } }),
  })
  if (!res.ok) throw new Error(`Storage list: ${res.status} ${await res.text()}`)
  const files = (await res.json()) as { name: string; created_at?: string; metadata?: { size?: number } }[]
  return files
    .filter((f) => f.name.endsWith('.zip'))
    .map((f) => ({ name: f.name, size: f.metadata?.size ?? 0, createdAt: f.created_at ?? '' }))
}

async function keepSnapshot(bytes: Uint8Array, at: Date): Promise<string> {
  const name = `nomadpay-backup-${at.toISOString().slice(0, 19).replace(/:/g, '-')}.zip`
  const res = await storage(`object/${BUCKET}/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/zip', 'x-upsert': 'true' }, body: bytes as unknown as BodyInit })
  if (!res.ok) throw new Error(`Storage upload: ${res.status} ${await res.text()}`)
  const old = (await snapshots()).slice(KEEP_SNAPSHOTS).map((f) => f.name)
  if (old.length) await storage(`object/${BUCKET}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: old }) })
  return name
}

// ---------- owner API (restore) ----------

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

async function signedInEmail(req: Request): Promise<string | null> {
  const auth = req.headers.get('authorization') ?? ''
  const jwt = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : ''
  if (jwt.split('.').length !== 3) return null
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${jwt}` } })
  if (!res.ok) return null
  const body = (await res.json()) as { email?: string }
  return (body.email ?? '').toLowerCase() || null
}

const KINDS = ['trip', 'destination', 'expense', 'settlement']
interface Incoming { id: string; kind: string; data: Record<string, unknown> }
const validRecord = (r: unknown): r is Incoming => {
  const x = r as Incoming
  return !!x && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 120 && KINDS.includes(x.kind)
    && typeof x.data === 'object' && x.data !== null && x.data.id === x.id && JSON.stringify(x.data).length <= 1_500_000
}

let lastTs = 0
const nextServerTs = () => (lastTs = Math.max(Date.now(), lastTs + 1))

const userRows = (userId: string) => all<Row>(`nomadpay_records?user_id=eq.${encodeURIComponent(userId)}`, 'id.asc')

/** Adds the backup's people and categories to the trip the account has now; nothing on it is removed or changed. */
function addToTrip(now: Record<string, unknown>, from: Record<string, unknown>): Record<string, unknown> {
  const union = (a: unknown, b: unknown) => {
    const list = Array.isArray(a) ? [...a] as { id: string }[] : []
    for (const x of Array.isArray(b) ? b as { id: string }[] : []) if (!list.some((y) => y.id === x.id)) list.push(x)
    return list
  }
  return { ...now, people: union(now.people, from.people), customCategories: union(now.customCategories, from.customCategories) }
}

async function restore(userId: string, incoming: Incoming[]): Promise<{ written: number; kept: number }> {
  const existing = new Map((await userRows(userId)).map((r) => [r.id, r]))
  const rows: Row[] = []
  let kept = 0
  for (const r of incoming) {
    const ex = existing.get(r.id)
    const live = ex && !ex.deleted
    if (live && r.kind !== 'trip') { kept++; continue }
    const data = live ? addToTrip(ex.data, r.data) : r.data
    const at = Math.max(Date.now(), Number(ex?.updated_at ?? 0) + 1)
    rows.push({ user_id: userId, id: r.id, kind: r.kind, data: { ...data, updatedAt: at }, updated_at: at, deleted: false, server_ts: nextServerTs() })
  }
  for (let i = 0; i < rows.length; i += 200) {
    await rest('nomadpay_records?on_conflict=user_id,id', { method: 'POST', body: JSON.stringify(rows.slice(i, i + 200)) }, { Prefer: 'resolution=merge-duplicates,return=minimal' })
  }
  return { written: rows.length, kept }
}

async function ownerApi(req: Request): Promise<Response> {
  const email = await signedInEmail(req)
  if (!email) return json({ ok: false, error: 'Please sign in' }, 401)
  const body = (await req.json().catch(() => null)) as { action?: string; name?: string; userId?: string; records?: unknown[] } | null
  const isOwner = !!OWNER && email === OWNER
  if (body?.action === 'whoami') return json({ ok: true, owner: isOwner })
  if (!isOwner) return json({ ok: false, error: 'Only the app owner can do this' }, 403)

  const userId = typeof body?.userId === 'string' && /^[0-9a-f-]{36}$/i.test(body.userId) ? body.userId : null
  switch (body?.action) {
    case 'snapshots':
      return json({ ok: true, snapshots: await snapshots() })
    case 'users':
      return json({ ok: true, users: (await users()).map((u) => ({ id: u.id, email: u.email ?? '', name: (u.user_metadata?.full_name ?? u.user_metadata?.name ?? null) as string | null })) })
    case 'snapshot': {
      const name = typeof body.name === 'string' && /^[\w.-]+\.zip$/.test(body.name) ? body.name : null
      if (!name) return json({ ok: false, error: 'Bad name' }, 400)
      const res = await storage(`object/${BUCKET}/${name}`)
      if (!res.ok) return json({ ok: false, error: 'Not found' }, 404)
      return new Response(res.body, { headers: { ...cors, 'Content-Type': 'application/zip' } })
    }
    case 'current':
      if (!userId) return json({ ok: false, error: 'Bad user' }, 400)
      return json({ ok: true, records: (await userRows(userId)).map((r) => ({ id: r.id, kind: r.kind, data: r.data, updatedAt: Number(r.updated_at), deleted: r.deleted })) })
    case 'restore': {
      if (!userId) return json({ ok: false, error: 'Bad user' }, 400)
      const records = Array.isArray(body.records) ? body.records.filter(validRecord) : []
      if (!records.length) return json({ ok: false, error: 'Nothing to restore' }, 400)
      const result = await restore(userId, records)
      await log(true, `restore ${userId}: wrote ${result.written}, kept ${result.kept} (by ${email})`)
      return json({ ok: true, ...result })
    }
    case 'backup_now': {
      const info = await backup(false)
      await log(true, `${info} (now, by ${email})`)
      return json({ ok: true, info })
    }
    default:
      return json({ ok: false, error: 'Unknown action' }, 400)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors })
  if (!SUPABASE_URL || !SERVICE_KEY) return new Response('Server not configured', { status: 500, headers: cors })
  if (!req.headers.get('x-backup-key')) {
    try {
      return await ownerApi(req)
    } catch (err) {
      return json({ ok: false, error: (err as Error).message }, 500)
    }
  }
  let key = ''
  try {
    key = await rest<string>('rpc/nomadpay_backup_key', { method: 'POST', body: '{}' })
  } catch {
    return new Response('Backup key unavailable', { status: 500 })
  }
  const given = req.headers.get('x-backup-key') ?? ''
  if (!key || given.length !== key.length || given !== key) return new Response('Forbidden', { status: 403 })

  const body = (await req.json().catch(() => null)) as { email?: boolean } | null
  try {
    const info = await backup(body?.email !== false)
    await log(true, info)
    return new Response(JSON.stringify({ ok: true, info }), { headers: { 'Content-Type': 'application/json' } })
  } catch (err) {
    const info = (err as Error).message
    await log(false, info)
    return new Response(JSON.stringify({ ok: false, error: info }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }
})
