'use client'

import { motion } from 'framer-motion'
import { Delete } from 'lucide-react'
import { useRef } from 'react'
import { haptic } from './ui'

const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '.', '0', '⌫', '+'] as const
const OPS = new Set(['÷', '×', '−', '+'])

export function applyKey(expr: string, key: string): string {
  if (key === '⌫') return expr.slice(0, -1)
  if (key === 'C') return ''
  const last = expr.slice(-1)
  if (OPS.has(key)) {
    if (!expr) return expr
    return OPS.has(last) || last === '.' ? expr.slice(0, -1) + key : expr + key
  }
  const segment = expr.split(/[÷×−+]/).pop() ?? ''
  if (key === '.') {
    if (segment.includes('.')) return expr
    return expr + (segment === '' ? '0.' : '.')
  }
  if (segment.includes('.') && segment.split('.')[1].length >= 2) return expr
  if (segment === '0') return expr.slice(0, -1) + key
  if (expr.length >= 24) return expr
  return expr + key
}

export function Keypad({ onKey }: { onKey: (key: string) => void }) {
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const press = (k: string) => {
    haptic(k === '⌫' ? 12 : 6)
    onKey(k)
  }
  return (
    <div className="grid grid-cols-4 gap-2 select-none">
      {KEYS.map((k) => {
        const op = OPS.has(k)
        return (
          <motion.button
            key={k}
            type="button"
            whileTap={{ scale: 0.92, transition: { duration: 0.05 } }}
            onClick={() => press(k)}
            onPointerDown={() => {
              if (k === '⌫') holdTimer.current = setTimeout(() => { haptic(25); onKey('C') }, 450)
            }}
            onPointerUp={() => clearTimeout(holdTimer.current)}
            onPointerLeave={() => clearTimeout(holdTimer.current)}
            aria-label={k === '⌫' ? 'Backspace (hold to clear)' : k}
            className={`num grid h-[52px] place-items-center rounded-2xl text-[22px] font-semibold transition-colors ${
              op ? 'bg-aurora/10 text-aurora' : 'bg-surface-2 active:bg-surface-3'
            }`}
          >
            {k === '⌫' ? <Delete className="size-5" /> : k}
          </motion.button>
        )
      })}
    </div>
  )
}
