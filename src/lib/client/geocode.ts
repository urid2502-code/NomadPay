/**
 * Place search via OpenStreetMap Nominatim (free, no key). Keep traffic low: callers debounce
 * searches, and the policy allows at most ~1 request/second.
 */
export interface Place {
  lat: number
  lng: number
  name: string
  detail: string
}

const BASE = 'https://nominatim.openstreetmap.org'

interface NominatimResult {
  lat: string
  lon: string
  name?: string
  display_name: string
}

const toPlace = (r: NominatimResult): Place => {
  const parts = r.display_name.split(',').map((s) => s.trim())
  const name = r.name || parts[0]
  return { lat: Number(r.lat), lng: Number(r.lon), name, detail: parts.filter((p) => p !== name).slice(0, 3).join(', ') }
}

export async function searchPlaces(query: string, opts: { countryCode?: string | null; lang?: string; signal?: AbortSignal } = {}): Promise<Place[]> {
  const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '6', 'accept-language': opts.lang ?? 'en' })
  if (opts.countryCode) params.set('countrycodes', opts.countryCode.toLowerCase())
  const res = await fetch(`${BASE}/search?${params}`, { signal: opts.signal })
  if (!res.ok) throw new Error(`Place search failed (${res.status})`)
  return ((await res.json()) as NominatimResult[]).map(toPlace)
}

export async function reversePlace(lat: number, lng: number, lang = 'en'): Promise<Place | null> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', zoom: '17', 'accept-language': lang })
  const res = await fetch(`${BASE}/reverse?${params}`)
  if (!res.ok) return null
  const json = (await res.json()) as NominatimResult & { error?: string }
  return json.error ? null : toPlace(json)
}
