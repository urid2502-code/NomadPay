import type { MetadataRoute } from 'next'
import { asset } from '@/lib/config'

export const dynamic = 'force-static'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NomadPay ג€” Travel Budget & Expenses',
    short_name: 'NomadPay',
    description: 'Offline-first travel budget with Apple Pay automation, multi-currency and splits.',
    start_url: asset('/'),
    scope: asset('/'),
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#121214',
    theme_color: '#121214',
    categories: ['finance', 'travel'],
    icons: [
      { src: asset('/icons/icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: asset('/icons/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: asset('/icons/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: asset('/icon.svg'), sizes: 'any', type: 'image/svg+xml' },
    ],
    shortcuts: [
      { name: 'Add expense', url: asset('/?add=1') },
      { name: 'Smart import', url: asset('/feed/?import=1') },
    ],
  }
}
