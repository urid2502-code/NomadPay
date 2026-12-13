// Generates src/lib/flagPalette.json: two dominant colours per country flag, tuned for the dark UI.
// Flags are rasterised so colours are weighted by area, not by how often they appear in the SVG.
// Run with: node scripts/gen-flag-palette.mjs   (needs `sharp`, available via Next.js)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const SRC = path.join('node_modules', 'country-flag-icons', '3x2')
const W = 60
const H = 40

const toHsl = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
const fromHsl = ([h, s, l]) => {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255))
}
const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Keeps the hue but makes the colour vivid and bright enough to read on a near-black background. */
function tune(rgb) {
  const [h, s, l] = toHsl(rgb)
  if (s < 0.15) return hex(fromHsl([h, s, Math.min(0.85, Math.max(0.7, l))]))
  return hex(fromHsl([h, Math.max(0.6, Math.min(0.95, s * 1.1)), Math.min(0.66, Math.max(0.55, l))]))
}

async function palette(file) {
  const { data } = await sharp(readFileSync(file)).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const buckets = new Map()
  for (let i = 0; i < data.length; i += 3) {
    const px = [data[i], data[i + 1], data[i + 2]]
    const key = px.map((v) => v >> 5).join(',')
    const b = buckets.get(key) ?? { n: 0, sum: [0, 0, 0] }
    b.n++; b.sum = b.sum.map((v, j) => v + px[j])
    buckets.set(key, b)
  }
  const colors = [...buckets.values()]
    .map((b) => ({ n: b.n, rgb: b.sum.map((v) => Math.round(v / b.n)) }))
    .filter((c) => c.n >= W * H * 0.03)
    .sort((a, b) => b.n - a.n)
  const colorful = colors.filter((c) => toHsl(c.rgb)[1] > 0.25 && toHsl(c.rgb)[2] > 0.12 && toHsl(c.rgb)[2] < 0.92)
  const pool = colorful.length ? colorful : colors
  const first = pool[0]
  const second = pool.find((c) => dist(c.rgb, first.rgb) > 90) ?? colors.find((c) => dist(c.rgb, first.rgb) > 90) ?? first
  return [tune(first.rgb), tune(second.rgb)]
}

const out = {}
for (const f of readdirSync(SRC).filter((x) => /^[A-Z]{2}\.svg$/.test(x)).sort()) {
  out[f.slice(0, 2)] = await palette(path.join(SRC, f))
}
writeFileSync(path.join('src', 'lib', 'flagPalette.json'), JSON.stringify(out) + '\n')
console.log(`[flag-palette] ${Object.keys(out).length} countries`, { TH: out.TH, VN: out.VN, KH: out.KH, IL: out.IL, LA: out.LA, JP: out.JP })
