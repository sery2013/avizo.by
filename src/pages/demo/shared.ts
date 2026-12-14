import { useEffect, useState } from 'react'
import { useCity } from '../../hooks/useCity'
import { fetchApartments, fetchDeals, fetchServices } from '../../lib/queries'
import { emptyFilters, type FeedEntry } from '../../lib/types'
import { categoryLabel } from '../../lib/constants'
import { formatPrice, timeAgo, unitLabel } from '../../lib/utils'

export type DemoTab = 'apartments' | 'masters' | 'services' | 'deals'

export const DEMO_TABS: { key: DemoTab; label: string }[] = [
  { key: 'apartments', label: 'Квартиры' },
  { key: 'masters', label: 'Мастера' },
  { key: 'services', label: 'Услуги' },
  { key: 'deals', label: 'Акции' },
]

const LIMIT = 24

export function useDemoFeed(tab: DemoTab, q: string) {
  const { city } = useCity()
  const [items, setItems] = useState<FeedEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    const filters = { ...emptyFilters, q: q.trim() }

    const load = async (): Promise<FeedEntry[]> => {
      if (tab === 'apartments') {
        const result = await fetchApartments(city, filters, 1, LIMIT)
        return result.items.map((item) => ({ kind: 'apartment' as const, item }))
      }
      if (tab === 'deals') {
        const result = await fetchDeals(city, filters, 1, LIMIT)
        return result.items.map((item) => ({ kind: 'deal' as const, item }))
      }
      const result = await fetchServices(tab === 'masters' ? 'repair' : 'other', city, filters, 1, LIMIT)
      return result.items.map((item) => ({ kind: 'service' as const, item }))
    }

    load()
      .then((next) => {
        if (!cancelled) setItems(next)
      })
      .catch((err: Error) => {
        if (cancelled) return
        setItems([])
        setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [tab, q, city])

  return { items, loading, error, city }
}

export interface DemoCard {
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

/** Приводим объявления разных типов к одному набору полей — вёрстка у каждого демо своя. */
export function cardInfo(entry: FeedEntry): DemoCard {
  const base = {
    id: entry.item.id,
    title: entry.item.title,
    photo: entry.item.photos?.[0] ?? null,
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
      ].filter(
        (value): value is string => Boolean(value),
      ),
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

export function listingHref(card: DemoCard): string {
  return `/listing/${card.kind}/${card.id}`
}

/** Демо не зависит от темы сайта: красим страницу и внешние поля через класс на <html>. */
export function useDemoSurface(variant: 1 | 2 | 3 | 4) {
  useEffect(() => {
    const html = document.documentElement
    const className = `demo-surface-${variant}`
    html.classList.add(className)
    return () => html.classList.remove(className)
  }, [variant])
}
