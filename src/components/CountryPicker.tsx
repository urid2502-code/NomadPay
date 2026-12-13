'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { countries } from 'country-flag-icons'
import { useMemo, useRef, useState } from 'react'
import { useApp, useT } from '@/lib/client/store'
import { Flag } from './Flag'

/** Searchable country list with flags (replaces the unstyleable native <select>). */
export function CountryPicker({ value, onChange }: { value: string | null; onChange: (code: string) => void }) {
  const lang = useApp((s) => s.lang)
  const t = useT()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const options = useMemo(() => {
    const local = new Intl.DisplayNames([lang === 'he' ? 'he' : 'en'], { type: 'region' })
    const en = new Intl.DisplayNames(['en'], { type: 'region' })
    return countries
      .filter((c) => /^[A-Z]{2}$/.test(c) && c !== 'EU' && (!c.startsWith('X') || c === 'XK'))
      .map((code) => ({ code, name: local.of(code) ?? code, en: en.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, lang))
  }, [lang])

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return options
    return options.filter((o) => o.name.toLowerCase().includes(needle) || o.en.toLowerCase().includes(needle) || o.code.toLowerCase() === needle)
  }, [options, q])

  const current = options.find((o) => o.code === value)

  const toggle = () => {
    setOpen((v) => !v)
    setQ('')
    setTimeout(() => input.current?.focus(), 150)
  }

  return (
    <div className="mb-4">
      <button type="button" onClick={toggle} className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-start text-sm">
        {current ? <Flag d={{ countryCode: current.code }} size="sm" /> : <Search className="size-4 text-faint" />}
        <span className={`flex-1 truncate ${current ? 'font-semibold' : 'text-faint'}`}>{current?.name ?? t('Choose a country')}</span>
        <ChevronDown className={`size-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-2 overflow-hidden rounded-2xl border border-line bg-surface-2">
              <div className="relative border-b border-line">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input
                  ref={input} value={q} onChange={(e) => setQ(e.target.value)} dir="auto"
                  placeholder={t('Search country')}
                  className="w-full bg-transparent py-2.5 pe-9 ps-9 text-sm outline-none placeholder:text-faint"
                />
                {q && <button type="button" onClick={() => setQ('')} className="absolute end-2 top-1/2 -translate-y-1/2 text-muted" aria-label={t('Clear')}><X className="size-4" /></button>}
              </div>
              <div className="max-h-64 overflow-y-auto overscroll-contain py-1" role="listbox">
                {filtered.map((o) => {
                  const selected = o.code === value
                  return (
                    <button
                      key={o.code} type="button" role="option" aria-selected={selected}
                      onClick={() => { onChange(o.code); setOpen(false) }}
                      className={`flex w-full items-center gap-2.5 px-3 py-2 text-start text-sm transition-colors ${selected ? 'bg-aurora/15 text-ink' : 'text-ink/90 hover:bg-surface-3'}`}
                    >
                      <Flag d={{ countryCode: o.code }} size="sm" />
                      <span className="flex-1 truncate" dir="auto">{o.name}</span>
                      {selected && <Check className="size-4 text-aurora" />}
                    </button>
                  )
                })}
                {filtered.length === 0 && <div className="px-3 py-4 text-center text-sm text-muted">{t('No country found')}</div>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
