'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { countries } from 'country-flag-icons'
import { useMemo, useState } from 'react'
import { useApp, useT } from '@/lib/client/store'
import type { Destination } from '@/lib/types'
import { Flag } from './Flag'

/**
 * One field for the destination: type a country (or any region name) and pick from the matching countries below.
 * Picking sets the flag/currency/colours via `onPick`; free text (e.g. "Northern Thailand") is kept as the name.
 */
export function CountryField({ d, onName, onPick }: { d: Destination; onName: (name: string) => void; onPick: (code: string) => void }) {
  const lang = useApp((s) => s.lang)
  const t = useT()
  const [open, setOpen] = useState(false)

  const options = useMemo(() => {
    const local = new Intl.DisplayNames([lang === 'he' ? 'he' : 'en'], { type: 'region' })
    const en = new Intl.DisplayNames(['en'], { type: 'region' })
    return countries
      .filter((c) => /^[A-Z]{2}$/.test(c) && c !== 'EU' && (!c.startsWith('X') || c === 'XK'))
      .map((code) => ({ code, name: local.of(code) ?? code, en: en.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, lang))
  }, [lang])

  const current = options.find((o) => o.code === d.countryCode)
  // Once a country is chosen and the name still matches it, show the full list again instead of a single hit.
  const needle = current && (d.name === current.en || d.name === current.name) ? '' : d.name.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!needle) return options
    const starts = options.filter((o) => o.name.toLowerCase().startsWith(needle) || o.en.toLowerCase().startsWith(needle))
    const contains = options.filter((o) => !starts.includes(o) && (o.name.toLowerCase().includes(needle) || o.en.toLowerCase().includes(needle)))
    return [...starts, ...contains]
  }, [options, needle])

  return (
    <div className="mb-3">
      <div className="relative flex items-center gap-3 overflow-hidden rounded-2xl border border-line bg-surface-2 p-3 ps-4 focus-within:border-aurora/60">
        <span className="absolute inset-y-0 start-0 w-1" style={{ background: `linear-gradient(180deg, ${d.gradient[0]}, ${d.gradient[1]})` }} />
        <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-surface"><Flag d={d} size="lg" /></span>
        <input
          className="min-w-0 flex-1 bg-transparent text-2xl font-bold outline-none placeholder:text-faint"
          placeholder={t('Search a country…')} value={d.name} dir="auto" autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => { onName(e.target.value); setOpen(true) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches[0] && needle) { e.preventDefault(); onPick(matches[0].code); setOpen(false) }
            if (e.key === 'Escape') setOpen(false)
          }}
        />
        {d.name && (
          <button type="button" onClick={() => { onName(''); onPick(''); setOpen(true) }} className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-muted" aria-label={t('Clear')}>
            <X className="size-4" />
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <div className="mt-2 max-h-60 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface-2 py-1" role="listbox">
              {matches.slice(0, 80).map((o) => {
                const selected = o.code === d.countryCode
                return (
                  <button
                    key={o.code} type="button" role="option" aria-selected={selected}
                    onClick={() => { onPick(o.code); setOpen(false) }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-start text-sm ${selected ? 'bg-aurora/15' : 'active:bg-surface-3'}`}
                  >
                    <Flag d={{ countryCode: o.code }} size="sm" />
                    <span className="flex-1 truncate" dir="auto">{o.name}</span>
                    {selected && <Check className="size-4 text-aurora" />}
                  </button>
                )
              })}
              {matches.length === 0 && (
                <button type="button" onClick={() => setOpen(false)} className="w-full px-3 py-3 text-center text-sm text-muted">
                  {t('No country found – “{name}” will be used as the name', { name: d.name })}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
