'use client'

import { motion } from 'framer-motion'
import type { ReactNode } from 'react'

export function Toggle({ checked, onChange, label, hint, icon }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center gap-3 py-2.5 text-start" role="switch" aria-checked={checked}>
      {icon && <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-muted">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${checked ? 'justify-end bg-emerald' : 'justify-start bg-surface-3'}`}>
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} className="size-5 rounded-full bg-white shadow" />
      </span>
    </button>
  )
}

export function Pill({ active, onClick, children, color, className = '' }: { active?: boolean; onClick?: () => void; children: ReactNode; color?: string; className?: string }) {
  const c = color ?? 'var(--accent)'
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${active ? '' : 'border-line bg-surface-2 text-muted hover:text-ink'} ${className}`}
      style={active ? { background: `color-mix(in srgb, ${c} 22%, transparent)`, borderColor: `color-mix(in srgb, ${c} 65%, transparent)`, color: c, boxShadow: `0 4px 16px -6px color-mix(in srgb, ${c} 70%, transparent)` } : undefined}
    >
      {children}
    </motion.button>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between px-1">
      <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-muted">{children}</h3>
      {action}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, id }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; id?: string }) {
  const layoutId = `seg-${id ?? options.map((x) => x.value).join('')}`
  return (
    <div className="flex rounded-2xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`relative flex-1 rounded-xl px-3 py-1.5 text-[13px] font-semibold transition-colors ${value === o.value ? 'text-ink' : 'text-muted'}`}
        >
          {value === o.value && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-xl bg-surface shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export const haptic = (ms = 8) => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(ms)
}
