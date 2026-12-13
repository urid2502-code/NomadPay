import { ImageResponse } from 'next/og'
import { logoSvg } from '@/lib/logo'

const SIZES = [180, 192, 512]

export const dynamicParams = false

export function generateStaticParams() {
  return SIZES.map((size) => ({ size: String(size) }))
}

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size)
  const src = `data:image/svg+xml;base64,${Buffer.from(logoSvg({ background: true, size })).toString('base64')}`
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: 'flex', background: '#031716' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={size} height={size} alt="" />
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=604800, immutable' } },
  )
}
