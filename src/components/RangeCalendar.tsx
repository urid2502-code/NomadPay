'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useApp, useT } from '@/lib/client/store'
import { addDays, parseISODate, spanDays, toISODate, todayISO } from '@/lib/dates'

/**
 * Month calendar for a single day or a range. The first tap picks a day; tapping a later day next turns it into a
 * range (the expense is spread over it). Tapping again starts over.
 */
export function RangeCalendar({ start, end, onChange, spread }: {
  start: string; end: string; onChange: (start: string, end: string) => void
  /** Set by a "Spread across days" toggle: true = first day + last day, false = a single day. Unset = tap two days. */
  spread?: boolean
}) {
  const lang = useApp((s) => s.lang)
  const t = useT()
  const today = todayISO()
  const [month, setMonth] = useState(() => start.slice(0, 7))
  // True right after a day was tapped: the next later day completes a range.
  const [anchor, setAnchor] = useState(false)
  const locale = lang === 'he' ? 'he-IL' : 'en-US'
  const weekStart = lang === 'he' ? 0 : 1

  const { title, cells, weekdays } = useMemo(() => {
    const first = parseISODate(`${month}-01`)
    const offset = (first.getDay() - weekStart + 7) % 7
    const gridStart = addDays(toISODate(first), -offset)
    const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i))
    const lastRowNeeded = days.slice(35).some((d) => d.startsWith(month))
    const names = Array.from({ length: 7 }, (_, i) => parseISODate(addDays(gridStart, i)).toLocaleDateString(locale, { weekday: 'narrow' }))
    return {
      title: first.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
      cells: lastRowNeeded ? days : days.slice(0, 35),
      weekdays: names,
    }
  }, [month, locale, weekStart])

  const shift = (n: number) => {
    const d = parseISODate(`${month}-01`)
    d.setMonth(d.getMonth() + n)
    setMonth(toISODate(d).slice(0, 7))
  }

  const pick = (day: string) => {
    if (spread !== undefined) {
      // Spread: a later day sets (or moves) the last day; an earlier one starts the range over.
      if (spread && day > start) onChange(start, day)
      else onChange(day, '')
      return
    }
    if (anchor && !end && day > start) {
      onChange(start, day)
      setAnchor(false)
    } else {
      onChange(day, '')
      setAnchor(true)
    }
  }

  const inRange = (d: string) => end && d > start && d < end

  return (
    <div className="rounded-2xl bg-surface-2 p-3" dir={lang === 'he' ? 'rtl' : 'ltr'}>
      <div className="mb-2 flex items-center justify-between">
        <button onClick={() => shift(-1)} className="grid size-8 place-items-center rounded-full text-muted active:bg-surface-3" aria-label={t('Previous month')}><ChevronLeft className="flip-rtl size-4" /></button>
        <span className="text-sm font-bold">{title}</span>
        <button onClick={() => shift(1)} className="grid size-8 place-items-center rounded-full text-muted active:bg-surface-3" aria-label={t('Next month')}><ChevronRight className="flip-rtl size-4" /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] font-semibold uppercase text-faint">
        {weekdays.map((w, i) => <span key={i} className="py-1">{w}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map((d) => {
          const isStart = d === start
          const isEnd = d === end
          const selected = isStart || isEnd
          const out = !d.startsWith(month)
          return (
            <button
              key={d} onClick={() => pick(d)}
              className={`num relative h-9 text-sm font-semibold ${inRange(d) ? 'bg-aurora/15' : ''} ${isStart && end ? 'rounded-s-full bg-aurora/15' : ''} ${isEnd ? 'rounded-e-full bg-aurora/15' : ''}`}
            >
              <span className={`mx-auto grid size-9 place-items-center rounded-full ${selected ? 'bg-aurora text-on-accent' : out ? 'text-faint' : d === today ? 'text-aurora' : ''}`}>
                {Number(d.slice(8))}
              </span>
            </button>
          )
        })}
      </div>
      <p className="num mt-2 text-center text-xs text-muted">
        {end ? t('Spread over {n} days', { n: spanDays(start, end) })
          : spread ? t('Tap the last day')
          : spread === false ? t('One day')
          : anchor ? t('Tap a later day to spread it over several days') : t('One day · tap two days to spread')}
      </p>
    </div>
  )
}
