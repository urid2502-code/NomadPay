'use client'

import { useState } from 'react'
import { asset } from '@/lib/config'
import { countryCodeOf } from '@/lib/flags'

const SIZES = {
  xs: 'h-3 w-[18px] rounded-[2px]',
  sm: 'h-3.5 w-[21px] rounded-[3px]',
  md: 'h-5 w-[30px] rounded-[4px]',
  lg: 'h-7 w-[42px] rounded-[5px]',
} as const

/**
 * Country flag rendered from a local SVG (works on Windows, which has no flag emoji, and offline).
 * Falls back to the emoji when the code is unknown.
 */
export function Flag({ d, size = 'sm', className = '' }: { d: { countryCode?: string; flag?: string }; size?: keyof typeof SIZES; className?: string }) {
  const code = countryCodeOf(d)
  const [failed, setFailed] = useState(false)
  if (!code || failed) return <span className={className}>{d.flag ?? '🌍'}</span>
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={asset(`/flags/${code}.svg`)}
      alt={code}
      className={`inline-block shrink-0 object-cover align-[-0.15em] shadow-[0_0_0_1px_rgba(0,0,0,0.12)] ${SIZES[size]} ${className}`}
      onError={() => setFailed(true)}
      draggable={false}
    />
  )
}
