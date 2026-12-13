const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD. */
export function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO() {
  return toISODate(new Date())
}

export function parseISODate(s: string) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function addDays(iso: string, days: number) {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** Whole days from a to b (b - a). */
export function diffDays(a: string, b: string) {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86400000)
}

/** Inclusive number of days in [start, end]. */
export function spanDays(start: string, end: string) {
  return Math.max(1, diffDays(start, end) + 1)
}

export function eachDay(start: string, end: string): string[] {
  const out: string[] = []
  const n = diffDays(start, end)
  for (let i = 0; i <= n; i++) out.push(addDays(start, i))
  return out
}

export function clampDate(d: string, min: string, max: string) {
  return d < min ? min : d > max ? max : d
}

export function formatDay(iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return parseISODate(iso).toLocaleDateString(dateLocale, opts)
}

let dateLocale = 'en-US'
let relative = { today: 'Today', yesterday: 'Yesterday', tomorrow: 'Tomorrow' }

/** Called when the UI language changes. */
export function setDateLocale(lang: 'en' | 'he') {
  dateLocale = lang === 'he' ? 'he-IL' : 'en-US'
  relative = lang === 'he' ? { today: 'היום', yesterday: 'אתמול', tomorrow: 'מחר' } : { today: 'Today', yesterday: 'Yesterday', tomorrow: 'Tomorrow' }
}

export function relativeDayLabel(iso: string, today = todayISO()) {
  const d = diffDays(iso, today)
  if (d === 0) return relative.today
  if (d === 1) return relative.yesterday
  if (d === -1) return relative.tomorrow
  return formatDay(iso, { weekday: 'short', month: 'short', day: 'numeric' })
}
