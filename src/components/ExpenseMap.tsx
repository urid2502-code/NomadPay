'use client'

import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet'
import { categoryMeta } from '@/lib/categories'
import { useApp } from '@/lib/client/store'
import { formatMoney } from '@/lib/currencies'
import { formatDay } from '@/lib/dates'
import type { Expense, HomeCurrency } from '@/lib/types'

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 13)
    else if (points.length > 1) map.fitBounds(points, { padding: [24, 24] })
  }, [map, points])
  return null
}

export default function ExpenseMap({ expenses, home }: { expenses: Expense[]; home: HomeCurrency }) {
  const custom = useApp((s) => s.trip.customCategories)
  const pinned = expenses.filter((e) => e.location)
  const points = pinned.map((e) => [e.location!.lat, e.location!.lng] as [number, number])
  const max = Math.max(1, ...pinned.map((e) => e.homeAmount))
  return (
    <MapContainer center={[15, 100]} zoom={4} scrollWheelZoom={false} className="h-72 w-full" attributionControl>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap" />
      <FitBounds points={points} />
      {pinned.map((e) => {
        const color = categoryMeta(e.category, custom).color
        return (
          <CircleMarker
            key={e.id}
            center={[e.location!.lat, e.location!.lng]}
            radius={5 + Math.sqrt(e.homeAmount / max) * 12}
            pathOptions={{ color, fillColor: color, fillOpacity: 0.55, weight: 1.5 }}
          >
            <Popup>
              <div style={{ fontFamily: 'inherit' }}>
                <strong>{e.title}</strong>
                <div>{formatMoney(e.homeAmount, home)} · {formatDay(e.date)}</div>
                <div style={{ opacity: 0.7 }}>{e.location?.label}</div>
              </div>
            </Popup>
          </CircleMarker>
        )
      })}
    </MapContainer>
  )
}
