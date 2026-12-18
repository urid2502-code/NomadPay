'use client'

import { motion, useReducedMotion } from 'framer-motion'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
// Bidi isolation marks that formatMoney wraps amounts in; the column layout is always left-to-right.
const BIDI = /[\u2066-\u2069\u200e\u200f]/g

/** One odometer wheel: the digits 0–9 stacked, slid so `digit` shows. */
function Wheel({ digit }: { digit: number }) {
  return (
    <span className="relative inline-block h-[1em] overflow-hidden" aria-hidden>
      {/* Keeps the wheel exactly one (tabular) digit wide. */}
      <span className="invisible">0</span>
      <motion.span
        className="absolute inset-x-0 top-0 flex flex-col"
        initial={{ y: '0%' }}
        animate={{ y: `${-digit * 10}%` }}
        transition={{ type: 'spring', stiffness: 140, damping: 20, mass: 0.9 }}
      >
        {DIGITS.map((d) => <span key={d} className="block h-[1em]">{d}</span>)}
      </motion.span>
    </span>
  )
}

/**
 * A number (any formatted text) whose digits roll like a counter when it changes. Wheels are keyed from the
 * right, so 980 → 1,020 rolls the units, tens and hundreds and adds the thousands. Other characters stay put.
 */
export function RollingText({ text, className, style }: { text: string; className?: string; style?: React.CSSProperties }) {
  const reduce = useReducedMotion()
  const clean = text.replace(BIDI, '')
  if (reduce) return <span className={`num ${className ?? ''}`} style={style}>{text}</span>
  const chars = [...clean]
  return (
    <span className={`num inline-flex leading-none ${className ?? ''}`} style={{ ...style, direction: 'ltr', unicodeBidi: 'isolate' }} aria-label={clean} role="text">
      {chars.map((ch, i) => {
        const key = chars.length - i
        return /\d/.test(ch)
          ? <Wheel key={`d${key}`} digit={Number(ch)} />
          : <span key={`c${key}-${ch}`} className="inline-block h-[1em] whitespace-pre" aria-hidden>{ch}</span>
      })}
    </span>
  )
}
