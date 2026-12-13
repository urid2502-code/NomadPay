// Bundles supabase/functions/nomadpay (+ shared src/lib code) and deploys it as a Supabase Edge Function.
//
//   SUPABASE_ACCESS_TOKEN=sbp_… node --use-system-ca scripts/deploy-function.mjs
//
// Reads NOMADPAY_API_TOKEN, NOMADPAY_OWNER_EMAIL, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local and
// stores them as function secrets. verify_jwt is off: the function validates sign-in sessions and shortcut keys itself.
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)
const pat = process.env.SUPABASE_ACCESS_TOKEN
const ref = new URL(env.SUPABASE_URL).hostname.split('.')[0]
if (!pat) throw new Error('Set SUPABASE_ACCESS_TOKEN (personal access token, sbp_…)')
if (!env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('.env.local needs SUPABASE_SERVICE_ROLE_KEY')

const api = `https://api.supabase.com/v1/projects/${ref}`
const headers = { Authorization: `Bearer ${pat}` }

const out = await build({
  entryPoints: ['supabase/functions/nomadpay/index.ts'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  write: false,
  minify: false,
  legalComments: 'none',
})
const code = out.outputFiles[0].text
console.log(`[deploy] bundled ${(code.length / 1024).toFixed(1)} KB`)

const secrets = await fetch(`${api}/secrets`, {
  method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify([
    ...(env.NOMADPAY_API_TOKEN ? [{ name: 'NOMADPAY_API_TOKEN', value: env.NOMADPAY_API_TOKEN }] : []),
    ...(env.NOMADPAY_OWNER_EMAIL ? [{ name: 'NOMADPAY_OWNER_EMAIL', value: env.NOMADPAY_OWNER_EMAIL }] : []),
    { name: 'NOMADPAY_SERVICE_KEY', value: env.SUPABASE_SERVICE_ROLE_KEY },
    { name: 'NOMADPAY_DEFAULT_HOME_CURRENCY', value: env.NOMADPAY_DEFAULT_HOME_CURRENCY || 'ILS' },
  ]),
})
if (!secrets.ok) throw new Error(`secrets: ${secrets.status} ${await secrets.text()}`)
console.log('[deploy] secrets set')

const form = new FormData()
form.append('metadata', JSON.stringify({ entrypoint_path: 'index.ts', name: 'nomadpay', verify_jwt: false }))
form.append('file', new Blob([code], { type: 'application/typescript' }), 'index.ts')
const res = await fetch(`${api}/functions/deploy?slug=nomadpay`, { method: 'POST', headers, body: form })
const text = await res.text()
if (!res.ok) throw new Error(`deploy: ${res.status} ${text}`)
const info = JSON.parse(text)
console.log(`[deploy] ${info.slug} v${info.version} ${info.status} → ${env.SUPABASE_URL}/functions/v1/nomadpay`)
