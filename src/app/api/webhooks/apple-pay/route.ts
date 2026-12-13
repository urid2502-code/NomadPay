import { buildApplePayExpense, type ApplePayPayload } from '@/lib/applePay'
import { isAuthorized, unauthorized } from '@/lib/server/auth'
import { getServerRates } from '@/lib/server/rates'
import { getStore } from '@/lib/server/store'
import type { Destination, HomeCurrency, Trip } from '@/lib/types'

export const dynamic = 'force-dynamic'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Api-Token',
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS })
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

/**
 * iOS Shortcuts "Transaction" automation target.
 * Body: { amount, currency?, merchant, card_name?, timestamp?, category?, notes?, lat?, lng? }
 */
export async function POST(req: Request) {
  if (!(await isAuthorized(req))) return unauthorized()
  const payload = await readPayload(req)
  if (!payload) return Response.json({ ok: false, error: 'Body must be JSON or form data' }, { status: 400, headers: CORS })

  try {
    const store = getStore()
    const [tripRecs, destRecs, rates] = await Promise.all([store.list('trip'), store.list('destination'), getServerRates()])
    const result = buildApplePayExpense(payload, {
      trip: (tripRecs[0]?.data as Trip | undefined) ?? null,
      destinations: destRecs.map((r) => r.data as Destination),
      rates,
      defaultHome: ((process.env.NOMADPAY_DEFAULT_HOME_CURRENCY ?? process.env.SMARTSPEND_DEFAULT_HOME_CURRENCY) === 'USD' ? 'USD' : 'ILS') as HomeCurrency,
    })
    if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: result.status, headers: CORS })

    const existing = await store.getById(result.expense.id)
    if (existing && !existing.deleted) {
      return Response.json({ ok: true, duplicate: true, message: 'Already logged ✓', expense: existing.data }, { headers: CORS })
    }
    await store.upsert([{ id: result.expense.id, kind: 'expense', updatedAt: result.expense.updatedAt, data: result.expense }])
    return Response.json({ ok: true, duplicate: false, message: result.message, expense: result.expense }, { status: 201, headers: CORS })
  } catch (err) {
    return Response.json({ ok: false, error: (err as Error).message }, { status: 502, headers: CORS })
  }
}

export function GET() {
  return Response.json({
    ok: true,
    usage: 'POST JSON { amount, currency, merchant, card_name, timestamp } with header "Authorization: Bearer <token>"',
  }, { headers: CORS })
}
