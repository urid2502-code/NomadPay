import 'server-only'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'

const DATA_DIR = path.join(process.cwd(), '.data')
const SECRET_FILE = path.join(DATA_DIR, 'secret.json')

let cached: string | undefined

/** API token from env, or an auto-generated dev token persisted in .data/secret.json. */
export async function getApiToken(): Promise<string | null> {
  const fromEnv = process.env.NOMADPAY_API_TOKEN ?? process.env.SMARTSPEND_API_TOKEN
  if (fromEnv) return fromEnv
  if (process.env.NODE_ENV === 'production') return null
  if (cached) return cached
  try {
    cached = JSON.parse(await fs.readFile(SECRET_FILE, 'utf8')).token as string
  } catch {
    cached = randomBytes(24).toString('base64url')
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(SECRET_FILE, JSON.stringify({ token: cached }, null, 2))
  }
  return cached
}

export function extractToken(req: Request): string | null {
  const auth = req.headers.get('authorization')
  if (auth?.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return req.headers.get('x-api-token') ?? new URL(req.url).searchParams.get('token')
}

export async function isAuthorized(req: Request) {
  const expected = await getApiToken()
  const given = extractToken(req)
  if (!expected || !given) return false
  const a = Buffer.from(expected)
  const b = Buffer.from(given)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function unauthorized(message = 'Missing or invalid API token') {
  return Response.json({ ok: false, error: message }, { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } })
}
