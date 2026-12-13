import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, PAYMENT_METHODS } from './categories'
import { translate } from './i18n'
import { HE } from './i18n.he'

function sourceKeys(dir: string, out = new Set<string>()) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f)
    if (statSync(p).isDirectory()) sourceKeys(p, out)
    else if (/\.tsx?$/.test(f) && !f.endsWith('.test.ts')) {
      for (const m of readFileSync(p, 'utf8').matchAll(/\b(?:t|translate\(\s*\w+\s*,)\(?\s*'((?:[^'\\]|\\.)*)'/g)) out.add(m[1])
    }
  }
  return out
}

describe('i18n', () => {
  it('has a Hebrew translation for every UI string, category and payment method', () => {
    const keys = [...sourceKeys(path.resolve(__dirname, '..')), ...CATEGORIES.map((c) => c.label), ...PAYMENT_METHODS.map((p) => p.label)]
    const missing = keys.filter((k) => !(k in HE))
    expect(missing).toEqual([])
  })
  it('interpolates variables and falls back to English', () => {
    expect(translate('he', 'Day {n} of {total}', { n: 3, total: 30 })).toBe('יום 3 מתוך 30')
    expect(translate('en', 'Day {n} of {total}', { n: 3, total: 30 })).toBe('Day 3 of 30')
    expect(translate('he', 'Not a real key')).toBe('Not a real key')
  })
})
