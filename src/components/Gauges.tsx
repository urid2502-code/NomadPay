'use client'

import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { useEffect, useState } from 'react'
import { formatMoney } from '@/lib/currencies'

/** Count-up money figure with tabular numerals so digits never jitter. */
export function AnimatedMoney({ value, currency, className, compact, decimals }: { value: number; currency: string; className?: string; compact?: boolean; decimals?: number }) {
  const d = decimals ?? (Math.abs(value) >= 100 ? 0 : 2)
  const mv = useMotionValue(value)
  const [text, setText] = useState(() => formatMoney(value, currency, { compact, decimals: d }))
  useEffect(() => {
    const controls = animate(mv, value, { type: 'spring', stiffness: 120, damping: 22, restDelta: 0.5 })
    return controls.stop
  }, [mv, value])
  useEffect(() => {
    setText(formatMoney(mv.get(), currency, { compact, decimals: d }))
    return mv.on('change', (v) => setText(formatMoney(v, currency, { compact, decimals: d })))
  }, [mv, currency, compact, d])
  return <span className={`num ${className ?? ''}`}>{text}</span>
}

export function RadialGauge({
  progress, color, size = 168, stroke = 12, children, track = 'var(--line-strong)', marker,
}: { progress: number; color: string; size?: number; stroke?: number; children?: React.ReactNode; track?: string; marker?: number }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(1, progress))
  const mv = useMotionValue(0)
  const offset = useTransform(mv, (p) => c * (1 - p))
  useEffect(() => {
    const controls = animate(mv, clamped, { type: 'spring', stiffness: 60, damping: 16 })
    return controls.stop
  }, [mv, clamped])
  const m = marker !== undefined ? Math.max(0, Math.min(1, marker)) : undefined
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      {/* Rotated inside the SVG, not with a CSS transform: a transformed layer over the card's glow made iOS Safari
          paint the gauge's square box in a different shade. */}
      <svg width={size} height={size} className="overflow-visible">
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {/* Glow: a wider, faint copy of the arc. (A CSS drop-shadow filter here made iOS Safari paint a visible square
            around the gauge on glass cards.) */}
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke + 8} strokeOpacity={0.16} fill="none" strokeLinecap="round"
          strokeDasharray={c} style={{ strokeDashoffset: offset }}
        />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} style={{ strokeDashoffset: offset }}
        />
        {m !== undefined && (
          <circle
            cx={size / 2 + r * Math.cos(2 * Math.PI * m)} cy={size / 2 + r * Math.sin(2 * Math.PI * m)} r={stroke / 2 + 2}
            fill="#E6F0F1" stroke="rgba(3,23,22,0.5)" strokeWidth={2}
          />
        )}
        </g>
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

/** Horizontal progress bar; fills from the inline start so it mirrors in Hebrew. */
export function LinearGauge({ progress, color, marker, height = 8 }: { progress: number; color: string; marker?: number; height?: number }) {
  const p = Math.max(0, Math.min(1, progress))
  return (
    <div className="relative w-full overflow-hidden rounded-full bg-surface-3" style={{ height }}>
      <motion.div
        className="absolute inset-y-0 start-0 rounded-full"
        style={{ background: `linear-gradient(90deg, ${color}aa, ${color})`, boxShadow: `0 0 10px ${color}55` }}
        initial={{ width: 0 }}
        animate={{ width: `${p * 100}%` }}
        transition={{ type: 'spring', stiffness: 80, damping: 18 }}
      />
      {marker !== undefined && marker > 0 && marker < 1 && (
        <div className="absolute inset-y-0 w-0.5 bg-gold" style={{ insetInlineStart: `${marker * 100}%` }} />
      )}
    </div>
  )
}
