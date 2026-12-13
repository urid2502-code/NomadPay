import { getHomeRate, type Currency } from './model'
import { cacheRate, getCachedRate } from './storage'

export type RateSource = 'live' | 'saved' | 'estimate'

export async function resolveExchangeRate(
  currency: Currency,
  homeCurrency: 'ILS' | 'USD',
  date: string,
): Promise<{ rate: number; source: RateSource }> {
  if (currency === homeCurrency) return { rate: 1, source: 'estimate' }
  const key = `${date}:${currency}:${homeCurrency}`

  if (navigator.onLine) {
    try {
      const response = await fetch(`https://api.frankfurter.app/${date}?from=${currency}&to=${homeCurrency}`)
      if (response.ok) {
        const payload = await response.json() as { rates?: Record<string, number> }
        const rate = payload.rates?.[homeCurrency]
        if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
          await cacheRate(key, rate)
          return { rate, source: 'live' }
        }
      }
    } catch (error) {
      console.warn('Live exchange rate unavailable; using the saved or estimated rate.', error)
    }
  }

  const cached = await getCachedRate(key)
  if (cached && Number.isFinite(cached) && cached > 0) return { rate: cached, source: 'saved' }
  return { rate: getHomeRate(currency, homeCurrency), source: 'estimate' }
}
