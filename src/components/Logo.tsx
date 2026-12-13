import { logoSvg } from '@/lib/logo'

const MARK = logoSvg({ id: 'nph', background: true, themed: true })

export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return <span className={`inline-block shrink-0 [&>svg]:size-full ${className}`} dangerouslySetInnerHTML={{ __html: MARK }} aria-hidden />
}

/** "NomadPay" wordmark: Nomad in ink, Pay in aurora green (always LTR). */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span dir="ltr" className={`font-display font-extrabold tracking-tight ${className}`}>
      Nomad<span className="grad-aurora">Pay</span>
    </span>
  )
}
