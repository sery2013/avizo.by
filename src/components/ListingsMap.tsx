import { useEffect, useMemo, useState } from 'react'
import L from 'leaflet'
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { Locate, X } from 'lucide-react'
import type { FeedEntry } from '../lib/types'
import { cityCenter, distanceKm, hasCoords, type LatLng } from '../lib/geo'
import { cn, formatPrice, plural, priceOf } from '../lib/utils'

const priceIcon = (label: string, active = false, approximate = false) =>
  L.divIcon({
    className: '',
    html: `<div style="transform:translate(-50%,-100%);white-space:nowrap;border-radius:999px;padding:4px 9px;font:700 12px/1.1 system-ui,sans-serif;color:#fff;background:${active ? '#111827' : approximate ? '#64748b' : '#3b5bfd'};box-shadow:0 3px 10px rgba(15,23,42,.3);border:2px solid #fff">${label}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })

const meIcon = () =>
  L.divIcon({
    className: '',
    html: '<div style="transform:translate(-50%,-50%);width:18px;height:18px;border-radius:999px;background:#3b5bfd;border:3px solid #fff;box-shadow:0 0 0 6px rgba(59,91,253,.22)"></div>',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  })

function priceText(entry: FeedEntry): string {
  const price = priceOf(entry)
  return price === null ? 'Цена по договорённости' : formatPrice(price)
}

const RADIUS_OPTIONS = [
  { meters: 500, label: '500 м' },
  { meters: 1000, label: '1 км' },
  { meters: 3000, label: '3 км' },
  { meters: 5000, label: '5 км' },
]

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(points.map((point) => [point.lat, point.lng] as [number, number]), { padding: [40, 40] })
    }
  }, [map, points])
  return null
}

function FlyTo({ point }: { point: LatLng | null }) {
  const map = useMap()
  useEffect(() => {
    if (point) map.flyTo([point.lat, point.lng], 14, { duration: 0.6 })
  }, [map, point])
  return null
}

export default function ListingsMap({
  entries,
  city,
  onOpen,
}: {
  entries: FeedEntry[]
  city: string
  onOpen: (entry: FeedEntry) => void
}) {
  const [me, setMe] = useState<LatLng | null>(null)
  const [radius, setRadius] = useState(1000)
  const [error, setError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)

  const allPlaced = useMemo(() => entries.filter((entry) => hasCoords(entry.item)), [entries])

  const placed = useMemo(() => {
    if (!me) return allPlaced
    return allPlaced.filter(
      (entry) => distanceKm(me, { lat: entry.item.lat as number, lng: entry.item.lng as number }) <= radius / 1000,
    )
  }, [allPlaced, me, radius])

  const center = allPlaced.length
    ? { lat: allPlaced[0].item.lat as number, lng: allPlaced[0].item.lng as number }
    : cityCenter(city)
  const points = useMemo(
    () => allPlaced.map((entry) => ({ lat: entry.item.lat as number, lng: entry.item.lng as number })),
    [allPlaced],
  )

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setError('Телефон не поддерживает определение местоположения')
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMe({ lat: position.coords.latitude, lng: position.coords.longitude })
        setLocating(false)
      },
      () => {
        setError('Не удалось определить местоположение — разрешите доступ к геолокации')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  const radiusLabel = RADIUS_OPTIONS.find((option) => option.meters === radius)?.label ?? `${radius} м`

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={me ? () => setMe(null) : locate}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition',
            me ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50',
          )}
        >
          {me ? <X size={13} /> : <Locate size={13} />}
          {me ? 'Сбросить' : locating ? 'Ищем вас…' : 'Рядом со мной'}
        </button>

        {me &&
          RADIUS_OPTIONS.map((option) => (
            <button
              key={option.meters}
              type="button"
              onClick={() => setRadius(option.meters)}
              className={cn(
                'rounded-full px-2.5 py-1.5 text-[12px] font-semibold transition',
                radius === option.meters
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50',
              )}
            >
              {option.label}
            </button>
          ))}

        {me && (
          <span className="text-[12px] text-slate-500">
            {placed.length} {plural(placed.length, 'объявление', 'объявления', 'объявлений')} в радиусе {radiusLabel}
          </span>
        )}
      </div>

      {error && <p className="mb-2 text-[12px] text-rose-600">{error}</p>}

      <div className="h-[420px] overflow-hidden rounded-2xl ring-1 ring-slate-200">
        <MapContainer center={[center.lat, center.lng]} zoom={12} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {me ? <FlyTo point={me} /> : <FitBounds points={points} />}

          {me && (
            <>
              <Marker position={[me.lat, me.lng]} icon={meIcon()}>
                <Popup>Вы здесь</Popup>
              </Marker>
              <Circle
                center={[me.lat, me.lng]}
                radius={radius}
                pathOptions={{ color: '#3b5bfd', weight: 2, fillColor: '#3b5bfd', fillOpacity: 0.08 }}
              />
            </>
          )}

          {placed.map((entry) => (
            <Marker
              key={`${entry.kind}-${entry.item.id}`}
              position={[entry.item.lat as number, entry.item.lng as number]}
              icon={priceIcon(
                `${entry.item.geo_accuracy === 'city' ? '≈ ' : ''}${priceText(entry)}`,
                entry.item.is_promoted,
                entry.item.geo_accuracy === 'city',
              )}
            >
              <Popup>
                <div style={{ minWidth: 180 }}>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: 13 }}>{entry.item.title}</p>
                  <p style={{ margin: '4px 0 8px', fontSize: 12, color: '#64748b' }}>
                    {entry.item.city} · {priceText(entry)}
                  </p>
                  {me && (
                    <p style={{ margin: '0 0 8px', fontSize: 11, color: '#64748b' }}>
                      {distanceKm(me, { lat: entry.item.lat as number, lng: entry.item.lng as number }).toFixed(1)} км от вас
                    </p>
                  )}
                  {entry.item.geo_accuracy === 'city' && (
                    <p style={{ margin: '0 0 8px', fontSize: 11, color: '#94a3b8' }}>
                      Точка примерная — в пределах города
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpen(entry)}
                    style={{ fontSize: 12, fontWeight: 700, color: '#3b5bfd' }}
                  >
                    Открыть объявление
                  </button>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <p className="mt-2 text-center text-[11.5px] text-slate-400">
        {me
          ? placed.length > 0
            ? `В радиусе ${radiusLabel} — ${placed.length} ${plural(placed.length, 'объявление', 'объявления', 'объявлений')}`
            : `В радиусе ${radiusLabel} ничего нет — увеличьте радиус`
          : placed.length > 0
            ? `На карте ${placed.length} ${plural(placed.length, 'объявление', 'объявления', 'объявлений')} с точкой`
            : 'Пока ни у одного объявления нет точки на карте'}
        {!me &&
          entries.length > allPlaced.length &&
          ` · ещё ${entries.length - allPlaced.length} без точки — смотрите списком`}
      </p>
    </div>
  )
}
