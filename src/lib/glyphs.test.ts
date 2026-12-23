import { describe, expect, it } from 'vitest'
import { EXTRA_GLYPHS, GLYPH_GROUPS, suggestGlyph } from './glyphs'

describe('category icons', () => {
  it('picks an icon from the name', () => {
    expect(['7-Eleven', 'סבן אילבן', 'מסאז׳', 'Thai massage', 'יוגה', 'עמלות', 'ATM', 'אימונים'].map(suggestGlyph))
      .toEqual(['store', 'store', 'massage', 'massage', 'yoga', 'fees', 'atm', 'fitness'])
    expect(suggestGlyph('xyz')).toBeNull()
  })
  it('offers every extra icon in the picker', () => {
    const offered = new Set(GLYPH_GROUPS.flatMap((g) => g.glyphs))
    expect(EXTRA_GLYPHS.filter((g) => !offered.has(g))).toEqual([])
  })
})
