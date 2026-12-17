import type { FeedEntry } from './types'
import { categoryLabel } from './constants'
import { formatPrice, realPhotos, timeAgo, unitLabel } from './utils'

export interface CardInfo {
  kind: 'apartment' | 'service' | 'deal'
  id: string
  title: string
  photo: string | null
  city: string
  district: string | null
  price: string
  meta: string[]
  tag: string | null
  created: string
  rating: number | null
  reviews: number
}

/** Объявления разных типов приводим к одному набору полей для компактной карточки. */
export function cardInfo(entry: FeedEntry): CardInfo {
  const base = {
    id: entry.item.id,
    title: entry.item.title,
    photo: realPhotos(entry.item.photos)[0] ?? null,
    city: entry.item.city,
    created: timeAgo(entry.item.created_at),
  }

  if (entry.kind === 'apartment') {
    const item = entry.item
    const meta = [
      item.rooms === 0 ? 'Студия' : item.rooms ? `${item.rooms} комн.` : null,
      item.area ? `${item.area} м²` : null,
      item.floor ? `${item.floor}/${item.total_floors ?? '?'} эт.` : null,
    ].filter((value): value is string => Boolean(value))
    return {
      ...base,
      kind: 'apartment',
      district: item.district,
      price: formatPrice(item.price, unitLabel(item.price_unit)),
      meta,
      tag: item.is_owner ? 'Собственник' : null,
      rating: null,
      reviews: 0,
    }
  }

  if (entry.kind === 'service') {
    const item = entry.item
    return {
      ...base,
      kind: 'service',
      district: null,
      price: formatPrice(item.price_from, unitLabel(item.price_unit)),
      meta: [
        categoryLabel(item.section === 'repair' ? 'masters' : 'services', item.category),
        item.experience_years ? `опыт ${item.experience_years} лет` : null,
      ].filter((value): value is string => Boolean(value)),
      tag: item.section === 'repair' ? 'Мастер' : 'Услуга',
      rating: item.reviews_count > 0 ? Number(item.rating) : null,
      reviews: item.reviews_count,
    }
  }

  const item = entry.item
  return {
    ...base,
    kind: 'deal',
    district: null,
    price: item.discount?.trim() || 'Акция',
    meta: [item.place_name, item.category].filter((value): value is string => Boolean(value)),
    tag: item.valid_until ? `до ${new Date(item.valid_until).toLocaleDateString('ru-RU')}` : 'Акция',
    rating: item.reviews_count > 0 ? Number(item.rating) : null,
    reviews: item.reviews_count,
  }
}
