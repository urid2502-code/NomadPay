'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { reversePlace, searchPlaces, type Place } from '@/lib/client/geocode'
import { getPosition } from '@/lib/client/image'
import { useApp, useT } from '@/lib/client/store'
import type { GeoPoint } from '@/lib/types'
import { Skeleton } from './ExpenseRow'

const PickerMap = dynamic(() => import('./PickerMap'), { ssr: false, loading: () => <Skeleton className="h-56 w-full" /> })

/**
 * Expense location: search a place by name, tap the map, or use GPS. The label stays editable.
 */
export function LocationField({ value, onChange, countryCode, center, onTyping }: {
  value?: GeoPoint
  onChange: (v: GeoPoint | undefined) => void
  countryCode?: string | null
  center?: [number, number]
  onTyping: (typing: boolean) => void
}) {
  const t = useT()
  const lang = useApp((s) => s.lang)
  const showToast = useApp((s) => s.showToast)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Place[]>([])
  const [busy, setBusy] = useState(false)
  const [locating, setLocating] = useState(false)
  const reqId = useRef(0)

  // Debounced search (Nominatim asks for ≤1 request/second).
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) { setResults([]); return }
    const id = ++reqId.current
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      setBusy(true)
      try {
        let found = await searchPlaces(q, { countryCode, lang, signal: ctrl.signal })
        if (!found.length && countryCode) found = await searchPlaces(q, { lang, signal: ctrl.signal })
        if (id === reqId.current) setResults(found)
      } catch {
        if (id === reqId.current && !ctrl.signal.aborted) setResults([])
      } finally {
        if (id === reqId.current) setBusy(false)
      }
    }, 650)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [query, countryCode, lang])

  const choose = (p: Place) => {
    onChange({ lat: p.lat, lng: p.lng, label: p.name })
    setResults([])
    setQuery('')
  }

  const pickOnMap = async (lat: number, lng: number) => {
    onChange({ lat, lng, label: value?.label })
    const place = await reversePlace(lat, lng, lang).catch(() => null)
    if (place) onChange({ lat, lng, label: place.name })
  }

  const useGps = async () => {
    setLocating(true)
    try {
      const pos = await getPosition()
      await pickOnMap(pos.coords.latitude, pos.coords.longitude)
      setOpen(true)
    } catch {
      showToast(t('Location unavailable'), 'error')
    } finally {
      setLocating(false)
    }
  }

  const focusProps = { onFocus: () => onTyping(true), onBlur: () => onTyping(false) }

  return (
    <div className="py-3">
      <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><MapPin className="size-4 text-muted" /> {t('Location')}</div>

      {value ? (
        <div className="flex items-center gap-2 rounded-2xl border border-aurora/40 bg-aurora/10 p-2 ps-3">
          <MapPin className="size-4 shrink-0 text-aurora" />
          <input
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none" dir="auto" value={value.label ?? ''} placeholder={t('Name this place')}
            onChange={(e) => onChange({ ...value, label: e.target.value })} {...focusProps}
          />
          <button onClick={() => setOpen((v) => !v)} className="rounded-lg bg-surface px-2 py-1 text-xs font-semibold text-muted">{open ? t('Close') : t('Change')}</button>
          <button onClick={() => { onChange(undefined); setOpen(false) }} className="grid size-7 place-items-center rounded-lg text-muted hover:text-coral" aria-label={t('Remove')}><X className="size-4" /></button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button onClick={() => setOpen(true)} className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong py-3 text-sm font-semibold text-muted">
            <Search className="size-4" />{t('Search or pick on map')}
          </button>
          <button onClick={useGps} className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong px-4 py-3 text-sm font-semibold text-muted" aria-label={t('Use my location')}>
            {locating ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}
          </button>
        </div>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-2 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input className="field py-2 ps-9 pe-9" dir="auto" placeholder={t('Search a place, e.g. Chiang Mai Night Bazaar')} value={query} onChange={(e) => setQuery(e.target.value)} {...focusProps} />
                {busy && <Loader2 className="absolute end-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-faint" />}
              </div>
              {results.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-line bg-surface-2">
                  {results.map((p) => (
                    <button key={`${p.lat},${p.lng}`} onClick={() => choose(p)} className="flex w-full items-start gap-2 border-b border-line px-3 py-2 text-start last:border-0 hover:bg-surface-3">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-aurora" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold" dir="auto">{p.name}</span>
                        <span className="block truncate text-xs text-muted" dir="auto">{p.detail}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <div className="overflow-hidden rounded-2xl border border-line">
                <PickerMap
                  center={value ? [value.lat, value.lng] : center ?? [15, 100]}
                  zoom={center ? 11 : 4}
                  pin={value ? [value.lat, value.lng] : null}
                  onPick={(lat, lng) => void pickOnMap(lat, lng)}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{t('Tap the map to drop a pin')}</span>
                <button onClick={useGps} className="inline-flex items-center gap-1 font-semibold text-aurora">
                  {locating ? <Loader2 className="size-3.5 animate-spin" /> : <Crosshair className="size-3.5" />}{t('Use my location')}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
