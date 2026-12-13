import 'server-only'
import { FALLBACK_RATES } from '../currencies'
import type { RatesTable } from '../types'

let memo: RatesTable | null = null
const TTL = 6 * 60 * 60 * 1000

/** Daily USD-based rates from open.er-api.com (no key), cached in memory, with an offline fallback. */
export async function getServerRates(): Promise<RatesTable> {
  if (memo && Date.now() - memo.fetchedAt < TTL) return memo
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { next: { revalidate: 21600 }, signal: AbortSignal.timeout(6000) })
    if (!res.ok) throw new Error(`rates ${res.status}`)
    const json = (await res.json()) as { result?: string; rates?: Record<string, number> }
    if (json.result !== 'success' || !json.rates) throw new Error('rates payload')
    memo = { base: 'USD', rates: { ...FALLBACK_RATES, ...json.rates }, fetchedAt: Date.now(), source: 'live' }
    return memo
  } catch {
    return memo ?? { base: 'USD', rates: { ...FALLBACK_RATES }, fetchedAt: Date.now(), source: 'fallback' }
  }
}
