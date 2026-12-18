/**
 * Accent palettes ("colour themes"). Each one drives the CSS tokens (accent, neon, glow), the in-app logo and the
 * Home hero card. Applied as CSS variables on <html>, before paint via the boot script, so there is no flash.
 */
export type AccentId = 'nomad' | 'lime' | 'violet' | 'sunset' | 'pink' | 'blue' | 'gold' | 'mono'

interface Tone { accent: string; neon: string; on: string }
export interface Accent { id: AccentId; label: string; dark: Tone; light: Tone }

export const ACCENTS: Accent[] = [
  // Brand default: the turquoise of the NomadPay logo (ribbon #00E3CF, "Pay" / plane #2CFBD8).
  { id: 'nomad', label: 'Nomad teal', dark: { accent: '#00E3CF', neon: '#2CFBD8', on: '#022430' }, light: { accent: '#00897E', neon: '#00B5A6', on: '#FFFFFF' } },
  { id: 'lime', label: 'Electric lime', dark: { accent: '#C6F432', neon: '#E4FF6B', on: '#0C1003' }, light: { accent: '#5C8A00', neon: '#86C400', on: '#FFFFFF' } },
  { id: 'violet', label: 'Ultraviolet', dark: { accent: '#9D7BFF', neon: '#C9B6FF', on: '#12082E' }, light: { accent: '#6D4AE0', neon: '#8B6CFF', on: '#FFFFFF' } },
  { id: 'sunset', label: 'Sunset', dark: { accent: '#FF8A5B', neon: '#FFB38A', on: '#2A0E04' }, light: { accent: '#D9541E', neon: '#F07A3F', on: '#FFFFFF' } },
  { id: 'pink', label: 'Hot pink', dark: { accent: '#FF4FA3', neon: '#FF8CC6', on: '#2A0716' }, light: { accent: '#D6247A', neon: '#F0479A', on: '#FFFFFF' } },
  { id: 'blue', label: 'Electric blue', dark: { accent: '#4D9FFF', neon: '#8CC4FF', on: '#04122A' }, light: { accent: '#1E66E0', neon: '#3D85F5', on: '#FFFFFF' } },
  { id: 'gold', label: 'Gold', dark: { accent: '#FFC53D', neon: '#FFE08A', on: '#2A1C00' }, light: { accent: '#A87200', neon: '#D69E1A', on: '#FFFFFF' } },
  { id: 'mono', label: 'Mono', dark: { accent: '#F2F2F3', neon: '#FFFFFF', on: '#0C0C0E' }, light: { accent: '#0C0C0E', neon: '#3A3A3F', on: '#FFFFFF' } },
]
export const DEFAULT_ACCENT: AccentId = 'nomad'

export const accentById = (id: string | null | undefined): Accent => ACCENTS.find((a) => a.id === id) ?? ACCENTS[0]

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** Blend `hex` towards black (`to` = 0) or white (`to` = 255) by `t`. */
export function shade(hex: string, t: number, to: 0 | 255 = 0) {
  return '#' + rgb(hex).map((c) => Math.round(c + (to - c) * t).toString(16).padStart(2, '0')).join('')
}
const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(', ')}, ${a})`

/** Relative luminance (WCAG) of a hex colour. */
function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Dark-mode hero gradient: as bright as the accent allows while white text still reads (lightest stop at
 *  luminance ≤ 0.2, ~4:1 with white), then deeper. Bright accents (lime, gold, mono) get darkened more. */
function heroStops(accent: string) {
  let t = 0.2
  while (t < 0.8 && luminance(shade(accent, t)) > 0.2) t += 0.02
  return [shade(accent, t), shade(accent, Math.min(t + 0.2, 0.9)), shade(accent, Math.min(t + 0.38, 0.94))] as const
}

/** Colours used outside CSS (gauges, hero, map pins). Hero and logo always sit on dark, so they use the dark tone. */
export function accentPalette(id: string | null | undefined) {
  const { dark, light } = accentById(id)
  return {
    accent: dark.accent,
    neon: dark.neon,
    soft: shade(dark.accent, 0.45, 255),
    // Dark mode: a lit, saturated accent (not a near-black one) – the card is coloured glass, white text still reads.
    hero: heroStops(dark.accent),
    // Light mode: the saturated light-theme accent – vivid, still dark enough for the white text on the card.
    heroLight: [light.accent, shade(light.accent, 0.18), shade(light.accent, 0.38)] as const,
  }
}

export function accentVars(id: string | null | undefined): Record<string, string> {
  const a = accentById(id)
  const c = a.dark.accent
  return {
    '--a-d': c, '--a-d-neon': a.dark.neon, '--a-d-on': a.dark.on, '--a-d-glow': alpha(a.dark.neon, 0.32),
    '--a-l': a.light.accent, '--a-l-neon': a.light.neon, '--a-l-on': a.light.on, '--a-l-glow': alpha(a.light.accent, 0.28),
    '--a-l-bgglow': alpha(a.light.neon, 0.08),
    // logo mark
    '--lg-neon': a.dark.neon, '--lg-accent': c, '--lg-mid': shade(c, 0.35), '--lg-dark': shade(c, 0.55),
    '--lg-deep': shade(c, 0.82), '--lg-ink': shade(c, 0.92), '--lg-tint': shade(c, 0.85, 255), '--lg-steel': shade(c, 0.4, 255),
  }
}

export function applyAccent(id: string | null | undefined) {
  const style = document.documentElement.style
  for (const [k, v] of Object.entries(accentVars(id))) style.setProperty(k, v)
}

/** Inline, pre-paint version of applyAccent for the root layout. Bumping ACCENT_RESET once moves everyone to the default. */
const ACCENT_RESET = '2'
export const accentBootScript = `try{var L=localStorage;if(L.getItem('np-accent-v')!=='${ACCENT_RESET}'){L.removeItem('np-accent');L.setItem('np-accent-v','${ACCENT_RESET}')}var A=${JSON.stringify(Object.fromEntries(ACCENTS.map((a) => [a.id, accentVars(a.id)])))};var v=A[L.getItem('np-accent')]||A['${DEFAULT_ACCENT}'];for(var k in v)document.documentElement.style.setProperty(k,v[k]);}catch(e){}`
