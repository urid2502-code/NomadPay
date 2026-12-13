import { HE } from './i18n.he'

export type Lang = 'en' | 'he'

/** English source strings are the keys; Hebrew falls back to English when a key is missing. */
export function translate(lang: Lang, key: string, vars?: Record<string, string | number>) {
  let s = lang === 'he' ? HE[key] ?? key : key
  if (vars) s = s.replace(/\{(\w+)\}/g, (_: string, k: string) => String(vars[k] ?? ''))
  return s
}
