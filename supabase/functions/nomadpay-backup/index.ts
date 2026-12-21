// NomadPay weekly backup: emails the owner an encrypted (AES-256 zip) copy of every user's synced data.
//
//   POST /functions/v1/nomadpay-backup   header x-backup-key: <key from Vault>   (called weekly by pg_cron, see supabase/backup.sql)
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

const svc = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }

interface Row { user_id: string | null; id: string; kind: string; data: Record<string, unknown>; updated_at: number; deleted: boolean; server_ts: number }
interface AuthUser { id: string; email?: string; created_at?: string; last_sign_in_at?: string; user_metadata?: Record<string, unknown> }

async function rest<T>(path: string, init: RequestInit = {}, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...svc, 'Content-Type': 'application/json', ...headers } })
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`)
  return res.json() as Promise<T>
}

/** Whole table, 1000 rows at a time (PostgREST's page limit). */
async function all<T>(table: string, order: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const page = await rest<T[]>(`${table}?select=*&order=${order}`, {}, { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' })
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

async function backup(): Promise<string> {
  const missing = [['RESEND_API_KEY', RESEND_KEY], ['NOMADPAY_BACKUP_EMAIL', TO], ['NOMADPAY_BACKUP_PASSWORD', PASSWORD]].filter(([, v]) => !v).map(([n]) => n)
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
  let full = build(true)
  const withReceipts = new TextEncoder().encode(full).length <= MAX_JSON_BYTES
  if (!withReceipts) full = build(false)

  const zip = new ZipWriter(new BlobWriter('application/zip'), { password: PASSWORD, encryptionStrength: 3 })
  await zip.add(`nomadpay-backup-${day}.json`, new TextReader(full))
  await zip.add(`nomadpay-expenses-${day}.csv`, new TextReader(expensesCsv(records, emailOf)))
  const blob = await zip.close()
  const bytes = new Uint8Array(await blob.arrayBuffer())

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
      Open it with 7-Zip (Windows), Keka or The Unarchiver (Mac). Keep this email: it is a full copy you can restore from.</p>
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
  return `sent ${mb} MB · ${people.length} accounts · ${count('expense')} expenses${withReceipts ? '' : ' · receipts omitted'}`
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  if (!SUPABASE_URL || !SERVICE_KEY) return new Response('Server not configured', { status: 500 })
  let key = ''
  try {
    key = await rest<string>('rpc/nomadpay_backup_key', { method: 'POST', body: '{}' })
  } catch {
    return new Response('Backup key unavailable', { status: 500 })
  }
  const given = req.headers.get('x-backup-key') ?? ''
  if (!key || given.length !== key.length || given !== key) return new Response('Forbidden', { status: 403 })

  try {
    const info = await backup()
    await log(true, info)
    return new Response(JSON.stringify({ ok: true, info }), { headers: { 'Content-Type': 'application/json' } })
  } catch (err) {
    const info = (err as Error).message
    await log(false, info)
    return new Response(JSON.stringify({ ok: false, error: info }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }
})
