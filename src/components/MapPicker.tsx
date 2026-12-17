import { useEffect, useState } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed, Loader2, X } from 'lucide-react'
import { cityCenter, type LatLng } from '../lib/geo'

const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:24px;height:24px;border-radius:50% 50% 50% 0;background:#3b5bfd;transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 3px 8px rgba(15,23,42,.35)"></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 24],
})

function ClickToPick({ onPick }: { onPick: (point: LatLng) => void }) {
  useMapEvents({
    click(event) {
      onPick({ lat: event.latlng.lat, lng: event.latlng.lng })
    },
  })
  return null
}

function Recenter({ center }: { center: LatLng }) {
  const map = useMap()
  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom(), { animate: true })
  }, [center.lat, center.lng, map])
  return null
}

export default function MapPicker({
  value,
  city,
  onChange,
}: {
  value: LatLng | null
  city: string
  onChange: (point: LatLng | null) => void
}) {
  const center = value ?? cityCenter(city)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const locate = () => {
    if (!navigator.geolocation) {
      setError('Браузер не поддерживает геолокацию')
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange({ lat: position.coords.latitude, lng: position.coords.longitude })
        setLocating(false)
      },
      () => {
        setError('Не удалось определить адрес. Нажмите на карту вручную.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div>
      <div className="relative h-[240px] overflow-hidden rounded-xl ring-1 ring-slate-200">
        <MapContainer
          center={[center.lat, center.lng]}
          zoom={value ? 16 : 12}
          scrollWheelZoom={false}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToPick onPick={onChange} />
          <Recenter center={center} />
          {value && (
            <Marker
              position={[value.lat, value.lng]}
              icon={pinIcon}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const point = (event.target as L.Marker).getLatLng()
                  onChange({ lat: point.lat, lng: point.lng })
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={locate}
          disabled={locating}
          className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[14px] font-semibold text-brand-700 ring-1 ring-brand-100"
        >
          {locating ? <Loader2 size={13} className="animate-spin" /> : <LocateFixed size={13} />}
          Где я сейчас
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[14px] font-semibold text-slate-500"
          >
            <X size={13} />
            Убрать точку
          </button>
        )}
        <span className="ml-auto text-[13px] text-slate-400">
          {value ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : 'нажмите на карту, чтобы поставить метку'}
        </span>
      </div>
      {error && <p className="mt-1 text-[13.5px] text-rose-500">{error}</p>}
    </div>
  )
}
