import { getApiToken } from '@/lib/server/auth'

export const dynamic = 'force-dynamic'

/**
 * Development convenience: hands the auto-generated token to the local app so sync and the
 * Shortcut guide work out of the box. Disabled in production, where the user pastes the token.
 */
export async function GET() {
  if (process.env.NODE_ENV === 'production') {
    return Response.json({ ok: false, error: 'Bootstrap is disabled in production' }, { status: 403 })
  }
  return Response.json({ ok: true, token: await getApiToken() })
}
