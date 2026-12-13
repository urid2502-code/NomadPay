import type { Metadata, Viewport } from 'next'
import { Heebo, Plus_Jakarta_Sans } from 'next/font/google'
import { Providers } from '@/components/Providers'
import './globals.css'

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', display: 'swap' })
const heebo = Heebo({ subsets: ['hebrew', 'latin'], variable: '--font-heebo', display: 'swap' })

export const metadata: Metadata = {
  title: 'NomadPay · Travel Budget & Expenses',
  description: 'Offline-first travel budget for multi-country backpacking trips — Apple Pay automation, multi-currency, splits.',
  applicationName: 'NomadPay',
  appleWebApp: { capable: true, title: 'NomadPay', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icons/192', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/180', sizes: '180x180', type: 'image/png' }],
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#EEF4F5' },
    { media: '(prefers-color-scheme: dark)', color: '#031716' },
  ],
}

// Runs before paint so the theme (default: follow the phone) and language direction never flash.
const bootScript = `try{var d=document.documentElement;var t=localStorage.getItem('np-theme')||'system';var k=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);d.classList.toggle('dark',k);d.style.colorScheme=k?'dark':'light';var l=localStorage.getItem('np-lang')||'en';d.lang=l;d.dir=l==='he'?'rtl':'ltr';}catch(e){}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={`${jakarta.variable} ${heebo.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
