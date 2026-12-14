import { useEffect, useState } from 'react'
import { useCity } from '../../hooks/useCity'
import { fetchApartments, fetchDeals, fetchServices } from '../../lib/queries'
import { emptyFilters, type FeedEntry } from '../../lib/types'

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

export { cardInfo, type CardInfo as DemoCard } from '../../lib/cardInfo'

export function listingHref(card: { kind: string; id: string }): string {
  return `/listing/${card.kind}/${card.id}`
}

/** Демо не зависит от темы сайта: красим страницу и внешние поля через класс на <html>. */
export function useDemoSurface(variant: 1 | 2 | 3 | 4 | 5) {
  useEffect(() => {
    const html = document.documentElement
    const className = `demo-surface-${variant}`
    html.classList.add(className)
    return () => html.classList.remove(className)
  }, [variant])
}
