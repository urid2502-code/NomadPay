'use client'

import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'

function Controller({ center, zoom, onPick }: { center: [number, number]; zoom: number; onPick: (lat: number, lng: number) => void }) {
  const map = useMap()
  useEffect(() => {
    map.flyTo(center, Math.max(map.getZoom(), zoom), { duration: 0.6 })
  }, [map, center, zoom])
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  return null
}

/** Small map: tap anywhere to drop the pin. */
export default function PickerMap({ center, zoom, pin, onPick }: { center: [number, number]; zoom: number; pin: [number, number] | null; onPick: (lat: number, lng: number) => void }) {
  return (
    <MapContainer center={center} zoom={zoom} scrollWheelZoom className="h-56 w-full" attributionControl>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap" />
      <Controller center={pin ?? center} zoom={pin ? 15 : zoom} onPick={onPick} />
      {pin && (
        <>
          <CircleMarker center={pin} radius={16} pathOptions={{ color: '#2DF5E0', weight: 0, fillColor: '#2DF5E0', fillOpacity: 0.25 }} />
          <CircleMarker center={pin} radius={7} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#19D3C5', fillOpacity: 1 }} />
        </>
      )}
    </MapContainer>
  )
}
