import type { Metadata, Viewport } from 'next'
import { Heebo, Inter, Plus_Jakarta_Sans } from 'next/font/google'
import { Providers } from '@/components/Providers'
import { accentBootScript } from '@/lib/accents'
import { asset } from '@/lib/config'
import './globals.css'

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', display: 'swap' })
const heebo = Heebo({ subsets: ['hebrew', 'latin'], variable: '--font-heebo', display: 'swap' })
// Amounts: Inter has crisp tabular digits and its own ₪ / € / ₫ glyphs (latin-ext), so symbol and digits match.
const inter = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-inter', display: 'swap' })

export const metadata: Metadata = {
  title: 'NomadPay · Travel Budget & Expenses',
  description: 'Offline-first travel budget for multi-country backpacking trips — Apple Pay automation, multi-currency, splits.',
  applicationName: 'NomadPay',
  appleWebApp: { capable: true, title: 'NomadPay', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: asset('/icons/favicon-64.png?v=2'), sizes: '64x64', type: 'image/png' }, { url: asset('/icons/icon-192.png?v=2'), sizes: '192x192', type: 'image/png' }],
    // ?v= busts iOS's cached home-screen icon when the logo changes.
    apple: [{ url: asset('/icons/icon-180.png?v=2'), sizes: '180x180', type: 'image/png' }],
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F2F2F4' },
    { media: '(prefers-color-scheme: dark)', color: '#121214' },
  ],
}

// Runs before paint so the theme (default: dark) and colour theme never flash. The app is English-only (LTR).
const bootScript = `try{var d=document.documentElement;var t=localStorage.getItem('np-theme')||'dark';var k=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);d.classList.toggle('dark',k);d.style.colorScheme=k?'dark':'light';localStorage.removeItem('np-lang');}catch(e){}${accentBootScript}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={`${jakarta.variable} ${heebo.variable} ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
