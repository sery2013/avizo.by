export interface LatLng {
  lat: number
  lng: number
}

/** Центры городов Беларуси — нужны для карты, когда у объявления нет точных координат. */
const CITY_COORDS: Record<string, LatLng> = {
  Минск: { lat: 53.9023, lng: 27.5619 },
  Гомель: { lat: 52.4412, lng: 30.9878 },
  Гродно: { lat: 53.6667, lng: 23.8167 },
  Брест: { lat: 52.0976, lng: 23.7341 },
  Витебск: { lat: 55.1904, lng: 30.2049 },
  Могилёв: { lat: 53.9007, lng: 30.3319 },
  Бобруйск: { lat: 53.1384, lng: 29.2214 },
  Барановичи: { lat: 53.1327, lng: 26.0139 },
  Борисов: { lat: 54.2311, lng: 28.5006 },
  Пинск: { lat: 52.1126, lng: 26.0958 },
  Орша: { lat: 54.5081, lng: 30.4178 },
  Мозырь: { lat: 52.0494, lng: 29.2456 },
  Солигорск: { lat: 52.7869, lng: 27.5411 },
  Новополоцк: { lat: 55.5318, lng: 28.6466 },
  Лида: { lat: 53.8833, lng: 25.3 },
  Молодечно: { lat: 54.3167, lng: 26.85 },
  Полоцк: { lat: 55.4856, lng: 28.7856 },
  Жлобин: { lat: 52.8926, lng: 30.0245 },
  Светлогорск: { lat: 52.6329, lng: 29.7385 },
  Речица: { lat: 52.3617, lng: 30.3917 },
  Жодино: { lat: 54.0986, lng: 28.3328 },
  Слуцк: { lat: 53.0274, lng: 27.5536 },
  Кобрин: { lat: 52.2136, lng: 24.3564 },
  Волковыск: { lat: 53.1561, lng: 24.4514 },
  Сморгонь: { lat: 54.4798, lng: 26.4 },
  Осиповичи: { lat: 53.3, lng: 28.6333 },
  Горки: { lat: 54.2833, lng: 30.9833 },
  Кричев: { lat: 53.7089, lng: 31.7167 },
  Дзержинск: { lat: 53.6828, lng: 27.0019 },
  Фаниполь: { lat: 53.75, lng: 27.3333 },
}

export const BELARUS_CENTER: LatLng = { lat: 53.7098, lng: 27.9534 }

export function cityCenter(city?: string | null): LatLng {
  if (city && CITY_COORDS[city]) return CITY_COORDS[city]
  return BELARUS_CENTER
}

export function hasCoords(value: { lat?: number | null; lng?: number | null }): boolean {
  return typeof value.lat === 'number' && typeof value.lng === 'number'
}


/** «850 м» / «1,2 км» — как показываем расстояние в карточках. */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} м`
  return `${km.toFixed(1).replace('.', ',')} км`
}

/** Расстояние между точками в километрах (формула гаверсинуса). */
export function distanceKm(from: LatLng, to: LatLng): number {
  const R = 6371
  const rad = (value: number) => (value * Math.PI) / 180
  const dLat = rad(to.lat - from.lat)
  const dLng = rad(to.lng - from.lng)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}
