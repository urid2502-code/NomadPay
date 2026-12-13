import { getServerRates } from '@/lib/server/rates'

export const revalidate = 21600

export async function GET() {
  const table = await getServerRates()
  return Response.json(table, { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } })
}
