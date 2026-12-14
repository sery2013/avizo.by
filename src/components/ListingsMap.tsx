import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import type { FeedEntry } from '../lib/types'
import { cityCenter, distanceKm, hasCoords, type LatLng } from '../lib/geo'
import { formatPrice, plural, priceOf } from '../lib/utils'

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

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(points.map((point) => [point.lat, point.lng] as [number, number]), { padding: [40, 40] })
    }
  }, [map, points])
  return null
}

function FlyTo({ point, radius }: { point: LatLng; radius: number }) {
  const map = useMap()
  useEffect(() => {
    const zoom = radius <= 1000 ? 15 : radius <= 3000 ? 13 : 12
    map.flyTo([point.lat, point.lng], zoom, { duration: 0.6 })
  }, [map, point, radius])
  return null
}

export default function ListingsMap({
  entries,
  city,
  near,
  radius,
  radiusLabel,
  onOpen,
}: {
  entries: FeedEntry[]
  city: string
  near: LatLng | null
  radius: number
  radiusLabel: string
  onOpen: (entry: FeedEntry) => void
}) {
  const allPlaced = useMemo(() => entries.filter((entry) => hasCoords(entry.item)), [entries])

  const center = allPlaced.length
    ? { lat: allPlaced[0].item.lat as number, lng: allPlaced[0].item.lng as number }
    : cityCenter(city)
  const points = useMemo(
    () => allPlaced.map((entry) => ({ lat: entry.item.lat as number, lng: entry.item.lng as number })),
    [allPlaced],
  )

  return (
    <div>
      <div className="h-[420px] overflow-hidden rounded-2xl ring-1 ring-slate-200">
        <MapContainer center={[center.lat, center.lng]} zoom={12} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {near ? <FlyTo point={near} radius={radius} /> : <FitBounds points={points} />}

          {near && (
            <>
              <Marker position={[near.lat, near.lng]} icon={meIcon()}>
                <Popup>Вы здесь</Popup>
              </Marker>
              <Circle
                center={[near.lat, near.lng]}
                radius={radius}
                pathOptions={{ color: '#3b5bfd', weight: 2, fillColor: '#3b5bfd', fillOpacity: 0.08 }}
              />
            </>
          )}

          {allPlaced.map((entry) => (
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
                  {near && (
                    <p style={{ margin: '0 0 8px', fontSize: 11, color: '#64748b' }}>
                      {distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number }).toFixed(1)} км от вас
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
        {near
          ? allPlaced.length > 0
            ? `В радиусе ${radiusLabel} — ${allPlaced.length} ${plural(allPlaced.length, 'объявление', 'объявления', 'объявлений')}`
            : `В радиусе ${radiusLabel} ничего нет — увеличьте радиус`
          : allPlaced.length > 0
            ? `На карте ${allPlaced.length} ${plural(allPlaced.length, 'объявление', 'объявления', 'объявлений')} с точкой`
            : 'Пока ни у одного объявления нет точки на карте'}
      </p>
    </div>
  )
}
