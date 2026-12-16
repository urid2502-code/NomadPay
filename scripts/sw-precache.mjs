// Runs after `next build`: writes the list of every file in out/ into out/sw.js, so the service worker can
// save the whole app on the first visit and every page works fully offline. The build's content hash becomes
// the worker's version, so each deploy installs a fresh copy (and unchanged files are reused, not re-downloaded).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const OUT = 'out'
const SW = path.join(OUT, 'sw.js')
if (!existsSync(SW)) {
  console.warn('[sw] out/sw.js not found; skipping precache manifest')
  process.exit(0)
}

// Left to the network: the tutorial video (large, needs byte ranges), the worker itself and GitHub Pages files.
const skip = (rel) => rel === 'sw.js' || rel === '.nojekyll' || rel.startsWith('tutorial/') && rel.endsWith('.mp4') || rel === '404.html' || rel.startsWith('404/') || rel.startsWith('_not-found/')

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) walk(full)
    else files.push(path.relative(OUT, full).split(path.sep).join('/'))
  }
}
walk(OUT)

const hash = createHash('sha256')
const urls = []
let bytes = 0
for (const rel of files.filter((f) => !skip(f))) {
  const data = readFileSync(path.join(OUT, rel))
  hash.update(rel).update(data)
  bytes += data.length
  // Pages are requested as "feed/", not "feed/index.html".
  urls.push(rel === 'index.html' ? '' : rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel)
}
const version = hash.digest('hex').slice(0, 12)

let sw = readFileSync(SW, 'utf8')
const before = sw
sw = sw.replace(/const VERSION = '[^']*'/, `const VERSION = '${version}'`)
sw = sw.replace(/const PRECACHE_FILES = \[\]/, `const PRECACHE_FILES = ${JSON.stringify(urls)}`)
if (sw === before || !sw.includes(version) || sw.includes('const PRECACHE_FILES = []')) {
  console.error('[sw] could not inject the precache manifest into out/sw.js')
  process.exit(1)
}
writeFileSync(SW, sw)
console.log(`[sw] ${urls.length} files (${(bytes / 1024 / 1024).toFixed(1)} MB) precached, version ${version}`)
