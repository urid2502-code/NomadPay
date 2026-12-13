import type { NextConfig } from 'next'

// Static export for GitHub Pages (https://<user>.github.io/NomadPay/). The backend is a Supabase Edge Function.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

const nextConfig: NextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
}

export default nextConfig
