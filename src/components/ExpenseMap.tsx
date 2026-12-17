'use client'

import 'leaflet/dist/leaflet.css'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import L from 'leaflet'
import { LocateFixed } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GeoJSON, MapContainer, useMap } from 'react-leaflet'
import { useT } from '@/lib/client/store'
import { BASE_PATH } from '@/lib/config'
import { formatMoney } from '@/lib/currencies'

export interface CountrySpend { code: string; name: string; flag: string; value: number }

type Shape = Feature<Geometry, { c: string }>

// Low → high spend.
const HEAT = ['#FFE08A', '#FFB547', '#FF8A3D', '#FF5A4E', '#E8335F']

function heat(t: number) {
  const x = Math.min(1, Math.max(0, t)) * (HEAT.length - 1)
  const i = Math.min(HEAT.length - 2, Math.floor(x))
  const f = x - i
  const a = HEAT[i].match(/\w\w/g)!.map((h) => parseInt(h, 16))
  const b = HEAT[i + 1].match(/\w\w/g)!.map((h) => parseInt(h, 16))
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(',')})`
}

let shapesPromise: Promise<FeatureCollection<Geometry, { c: string }>> | null = null
const loadShapes = () => (shapesPromise ??= fetch(`${BASE_PATH}/geo/countries.json`).then((r) => {
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}).catch((e) => { shapesPromise = null; throw e }))

/** Frame the countries you spent in (the whole world when there are none). */
function fit(map: L.Map, shapes: Shape[], animate = false) {
  if (!shapes.length) { map.setView([20, 10], 1, { animate }); return }
  const bounds = L.geoJSON(shapes as unknown as GeoJSON.FeatureCollection).getBounds()
  if (bounds.isValid()) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 6, animate })
}

function FitTo({ shapes }: { shapes: Shape[] }) {
  const map = useMap()
  useEffect(() => fit(map, shapes), [map, shapes])
  return null
}

/** Heat map: each country you spent in, coloured by how much you spent there. */
export default function ExpenseMap({ spend, home }: { spend: CountrySpend[]; home: string }) {
  const t = useT()
  const [shapes, setShapes] = useState<Shape[] | null>(null)
  const [failed, setFailed] = useState(false)
  const mapRef = useRef<L.Map | null>(null)
  useEffect(() => {
    let alive = true
    loadShapes().then((fc) => alive && setShapes(fc.features)).catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [])

  const byCode = useMemo(() => new Map(spend.map((s) => [s.code.toUpperCase(), s])), [spend])
  const max = Math.max(1, ...spend.map((s) => s.value))
  const total = spend.reduce((s, c) => s + c.value, 0)
  const visited = useMemo(() => (shapes ?? []).filter((f) => byCode.has(f.properties.c)), [shapes, byCode])
  // Re-key the layer when the numbers change, so colours and labels redraw.
  const layerKey = spend.map((s) => `${s.code}:${Math.round(s.value)}`).join('|')

  return (
    <div className="relative">
      <MapContainer
        ref={mapRef}
        center={[20, 10]} zoom={1} minZoom={1} maxZoom={7} scrollWheelZoom={false} zoomControl={false}
        attributionControl={false} worldCopyJump className="np-heatmap h-72 w-full"
      >
        {shapes && (
          <>
            <GeoJSON
              key={layerKey}
              data={{ type: 'FeatureCollection', features: shapes } as GeoJSON.FeatureCollection}
              style={(f) => {
                const s = byCode.get((f as Shape).properties.c)
                return s
                  ? { className: 'np-geo-hit', fillColor: heat(Math.sqrt(s.value / max)), fillOpacity: 0.92, color: '#fff', weight: 1, opacity: 0.6 }
                  : { className: 'np-geo-base', fillOpacity: 1, weight: 0.6, opacity: 1 }
              }}
              onEachFeature={(f, layer) => {
                const s = byCode.get((f as Shape).properties.c)
                if (!s) { (layer as L.Path).options.interactive = false; return }
                const pct = total ? Math.round((s.value / total) * 100) : 0
                layer.bindPopup(`<strong>${s.flag} ${s.name}</strong><div>${formatMoney(s.value, home)} · ${pct}%</div>`)
              }}
            />
            <FitTo shapes={visited} />
          </>
        )}
      </MapContainer>

      {shapes && (
        <button
          onClick={() => mapRef.current && fit(mapRef.current, visited, true)}
          className="absolute end-2.5 top-2.5 z-[2] grid size-9 place-items-center rounded-full bg-surface/85 text-ink shadow-md backdrop-blur active:scale-90"
          aria-label={t('Re-center map')} title={t('Re-center map')}
        >
          <LocateFixed className="size-[18px]" />
        </button>
      )}

      {(failed || (shapes && !spend.length)) && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">
          {failed ? t('Open the map once online to use it offline.') : t('Add expenses to a destination to see where your money went.')}
        </div>
      )}

      {spend.length > 0 && (
        <div className="flex items-center gap-2 px-2 pb-1 pt-2.5 text-[11px] text-muted" dir="ltr">
          <span className="num">{formatMoney(Math.min(...spend.map((s) => s.value)), home, { compact: true })}</span>
          <span className="h-1.5 flex-1 rounded-full" style={{ background: `linear-gradient(90deg, ${HEAT.join(',')})` }} />
          <span className="num">{formatMoney(max, home, { compact: true })}</span>
        </div>
      )}
      {spend.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1.5 pb-1.5 pt-2">
          {[...spend].sort((a, b) => b.value - a.value).map((s) => (
            <span key={s.code} className="num inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold">
              <span className="size-2.5 rounded-full" style={{ background: heat(Math.sqrt(s.value / max)) }} />
              <span>{s.flag}</span>
              <span className="text-muted">{s.name}</span>
              <span>{formatMoney(s.value, home)}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
