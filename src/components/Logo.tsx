import { asset } from '@/lib/config'

/** NomadPay emblem (hiker, mountain, sun, plane and the "N" ribbon) as a rounded app-icon tile. */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static export: next/image optimisation is unavailable
    <img
      src={asset('/brand/mark.png')}
      alt=""
      aria-hidden
      draggable={false}
      className={`inline-block shrink-0 select-none rounded-[26%] shadow-[0_0_0_1px_rgba(255,255,255,0.08),0_4px_14px_-6px_rgba(0,227,207,0.45)] ${className}`}
    />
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
