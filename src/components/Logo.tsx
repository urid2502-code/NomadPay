import { asset } from '@/lib/config'

/**
 * NomadPay emblem (hiker, mountain, sun, plane and the "N" ribbon). Light mode: the emblem alone on the page;
 * dark mode: on a black rounded tile (see .logo-mark in globals.css).
 */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <span className={`logo-mark inline-grid shrink-0 place-items-center rounded-[26%] ${className}`} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- static export: next/image optimisation is unavailable */}
      <img src={asset('/brand/emblem.png')} alt="" draggable={false} className="size-full select-none object-contain" />
    </span>
  )
}

/** "NomadPay" wordmark: Nomad in ink, Pay in the accent colour (always LTR). */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span dir="ltr" className={`font-display font-extrabold tracking-tight ${className}`}>
      Nomad<span className="grad-aurora">Pay</span>
    </span>
  )
}
