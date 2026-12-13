import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NomadPay — Travel Budget & Expenses',
    short_name: 'NomadPay',
    description: 'Offline-first travel budget with Apple Pay automation, multi-currency and splits.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#07090E',
    theme_color: '#07090E',
    categories: ['finance', 'travel'],
    icons: [
      { src: '/icons/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    shortcuts: [
      { name: 'Add expense', url: '/?add=1' },
      { name: 'Smart import', url: '/feed?import=1' },
    ],
  }
}
