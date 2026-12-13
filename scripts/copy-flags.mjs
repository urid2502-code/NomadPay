// Copies MIT-licensed country flag SVGs (country-flag-icons, 3:2) into public/flags so they are
// served locally and cached offline by the service worker. Runs before `dev` and `build`.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import path from 'node:path'

const src = path.join('node_modules', 'country-flag-icons', '3x2')
const dest = path.join('public', 'flags')

if (!existsSync(src)) {
  console.warn('[flags] country-flag-icons not installed; skipping')
  process.exit(0)
}
mkdirSync(dest, { recursive: true })
let n = 0
for (const f of readdirSync(src)) {
  if (!f.endsWith('.svg')) continue
  copyFileSync(path.join(src, f), path.join(dest, f))
  n++
}
console.log(`[flags] ${n} flags ready in public/flags`)
