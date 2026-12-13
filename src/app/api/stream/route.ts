import { isAuthorized, unauthorized } from '@/lib/server/auth'
import { getStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const POLL_MS = 3000
const LIFETIME_MS = 55_000

/**
 * Server-Sent Events: emits `change` when new records (e.g. Apple Pay webhook expenses) land, so open
 * apps pull them instantly. Connections end after ~55 s and EventSource reconnects automatically.
 * Token goes in `?token=` because EventSource cannot send headers.
 */
export async function GET(req: Request) {
  if (!(await isAuthorized(req))) return unauthorized()
  const store = getStore()
  let since = Date.now()
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (chunk: string) => {
        try { controller.enqueue(encoder.encode(chunk)) } catch { /* client went away */ }
      }
      write('retry: 3000\n\n')
      write(`event: ready\ndata: ${JSON.stringify({ since })}\n\n`)
      const end = Date.now() + LIFETIME_MS
      while (!req.signal.aborted && Date.now() < end) {
        await new Promise((r) => setTimeout(r, POLL_MS))
        if (req.signal.aborted) break
        try {
          const changes = await store.changesSince(since)
          if (changes.length) {
            since = changes.reduce((m, r) => Math.max(m, r.serverTs), since)
            write(`event: change\ndata: ${JSON.stringify({ count: changes.length, cursor: since })}\n\n`)
          } else {
            write(': ping\n\n')
          }
        } catch {
          write(': store-error\n\n')
        }
      }
      try { controller.close() } catch { /* already closed */ }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
