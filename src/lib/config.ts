/**
 * Deployment config. The app is a static site (GitHub Pages) and talks to the NomadPay Supabase Edge Function.
 * NEXT_PUBLIC_BASE_PATH is "/NomadPay" on GitHub Pages and empty locally.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'https://vnufoudpevieaoctdpsr.supabase.co/functions/v1/nomadpay').replace(/\/$/, '')

/** Public address of the installed app (used for "connect another device" links/QR). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://urid2502-code.github.io/NomadPay').replace(/\/$/, '')

/** Prefixes a path in /public with the base path ("/flags/TH.svg" → "/NomadPay/flags/TH.svg"). */
export const asset = (path: string) => `${BASE_PATH}${path.startsWith('/') ? path : `/${path}`}`
