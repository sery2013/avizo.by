import { useCallback, useState } from 'react'
import type { LatLng } from '../lib/geo'

export const RADIUS_OPTIONS = [
  { meters: 500, label: '500 м' },
  { meters: 1000, label: '1 км' },
  { meters: 3000, label: '3 км' },
  { meters: 5000, label: '5 км' },
]

/** Разбирает ссылку вида `?near=53.9023,27.5619` — так можно поделиться точкой поиска. */
export function parseNearParam(value: string | null): LatLng | null {
  if (!value) return null
  const [lat, lng] = value.split(',').map(Number)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

/** Геопозиция пользователя и радиус поиска «рядом со мной». */
export function useNearby(initial: LatLng | null = null) {
  const [near, setNear] = useState<LatLng | null>(initial)
  const [radius, setRadius] = useState(1000)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const locate = useCallback(() => {
    if (near) {
      setNear(null)
      setError(null)
      return
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setError('Телефон не поддерживает определение местоположения')
      return
    }
    setBusy(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setNear({ lat: position.coords.latitude, lng: position.coords.longitude })
        setBusy(false)
      },
      () => {
        setError('Не удалось определить местоположение — разрешите доступ к геолокации')
        setBusy(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }, [near])

  return {
    near,
    radius,
    setRadius,
    busy,
    error,
    locate,
    clear: () => {
      setNear(null)
      setError(null)
    },
    label: RADIUS_OPTIONS.find((option) => option.meters === radius)?.label ?? `${radius} м`,
  }
}
