import { useSyncExternalStore } from 'react'
import { useEffect } from 'react'
import { getSupabase } from './supabase'

export type PriceKind = 'apartment' | 'service'

export interface PricePoint {
  price: number
  at: string
  /** Единица цены: месяц, сутки, «за всё». Без неё снижение считать нельзя. */
  unit: string | null
}

export interface PriceDrop {
  /** Цена в начале окна наблюдения. */
  from: number
  /** Текущая цена. */
  to: number
  /** Насколько упала, в BYN (положительное число). */
  diff: number
  /** Насколько упала, в процентах. */
  percent: number
  /** Когда зафиксировано последнее снижение. */
  changedAt: string
  /** Точки за 30 дней для графика. */
  points: PricePoint[]
}

const WINDOW_DAYS = 30
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

const cache = new Map<string, PriceDrop | null>()
const requested = new Set<string>()
const queue = new Map<PriceKind, Set<string>>()

let version = 0
const listeners = new Set<() => void>()

function notify() {
  version += 1
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function snapshot() {
  return version
}

const keyOf = (kind: PriceKind, id: string) => `${kind}:${id}`

const MIN_PERCENT = 3
const MAX_PERCENT = 45

function buildDrop(points: PricePoint[]): PriceDrop | null {
  if (points.length < 2) return null
  const last = points[points.length - 1]
  const weekAgo = Date.now() - WEEK_MS
  const weekPoints = points.filter((point) => new Date(point.at).getTime() >= weekAgo)
  const baseline = weekPoints.length > 1 ? weekPoints[0] : points[0]
  // «За всё» и «в месяц» — разные величины: сравниваем только одинаковые единицы.
  if (!baseline.unit || baseline.unit !== last.unit || baseline.price <= 0) return null
  const diff = Math.round(baseline.price - last.price)
  if (diff <= 0) return null
  const percent = Math.round((diff / baseline.price) * 100)
  if (percent < MIN_PERCENT || percent > MAX_PERCENT) return null
  return { from: Math.round(baseline.price), to: Math.round(last.price), diff, percent, changedAt: last.at, points }
}

async function flush(kind: PriceKind) {
  const ids = queue.get(kind)
  queue.delete(kind)
  if (!ids || ids.size === 0) return
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  try {
    const { data, error } = await getSupabase()
      .from('price_history')
      .select('item_id,price,price_unit,recorded_at')
      .eq('kind', kind)
      .in('item_id', [...ids])
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: true })
    if (error) throw error
    const grouped = new Map<string, PricePoint[]>()
    for (const row of (data ?? []) as {
      item_id: string
      price: number | string
      price_unit: string | null
      recorded_at: string
    }[]) {
      const list = grouped.get(row.item_id) ?? []
      list.push({ price: Number(row.price), at: row.recorded_at, unit: row.price_unit })
      grouped.set(row.item_id, list)
    }
    for (const id of ids) {
      cache.set(keyOf(kind, id), buildDrop(grouped.get(id) ?? []))
    }
  } catch {
    // Историю цен показываем как необязательное дополнение - без неё карточка работает.
    for (const id of ids) cache.set(keyOf(kind, id), null)
  }
  notify()
}

let scheduled = false
function schedule() {
  if (scheduled) return
  scheduled = true
  setTimeout(() => {
    scheduled = false
    const kinds = [...queue.keys()]
    void Promise.all(kinds.map((kind) => flush(kind)))
  }, 30)
}

function request(kind: PriceKind, id: string) {
  const key = keyOf(kind, id)
  if (requested.has(key) || cache.has(key)) return
  requested.add(key)
  const set = queue.get(kind) ?? new Set<string>()
  set.add(id)
  queue.set(kind, set)
  schedule()
}

/**
 * Снижение цены для карточки в ленте. Запросы на видимые карточки объединяются
 * в один запрос к базе, поэтому лента не делает запрос на каждое объявление.
 */
export function usePriceDrop(kind: PriceKind | null | undefined, id: string | undefined) {
  useSyncExternalStore(subscribe, snapshot, snapshot)
  useEffect(() => {
    if (!kind || !id) return
    request(kind, id)
  }, [kind, id])
  if (!kind || !id) return null
  return cache.get(keyOf(kind, id)) ?? null
}

/**
 * Снижения цены для списка объявлений (избранное, мои объявления).
 * Возвращает словарь `kind:id` → скидка; null, если цена не падала.
 */
export function usePriceDrops(refs: { kind: PriceKind; id: string }[]) {
  useSyncExternalStore(subscribe, snapshot, snapshot)
  const key = refs.map((ref) => keyOf(ref.kind, ref.id)).join('|')
  useEffect(() => {
    refs.forEach((ref) => request(ref.kind, ref.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const result: Record<string, PriceDrop | null> = {}
  refs.forEach((ref) => {
    result[keyOf(ref.kind, ref.id)] = cache.get(keyOf(ref.kind, ref.id)) ?? null
  })
  return result
}

/** Полная история цены для страницы объявления. */
export async function fetchPriceHistory(kind: PriceKind, id: string): Promise<PriceDrop | null> {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const { data, error } = await getSupabase()
    .from('price_history')
    .select('price,price_unit,recorded_at')
    .eq('kind', kind)
    .eq('item_id', id)
    .gte('recorded_at', since)
    .order('recorded_at', { ascending: true })
  if (error) throw error
  const points = ((data ?? []) as { price: number | string; price_unit: string | null; recorded_at: string }[]).map(
    (row) => ({ price: Number(row.price), at: row.recorded_at, unit: row.price_unit }),
  )
  const drop = buildDrop(points)
  cache.set(keyOf(kind, id), drop)
  notify()
  return drop
}

export interface DistrictAverage {
  average: number
  count: number
}

/** Средняя цена похожих объявлений в городе - для сравнения «дороже/дешевле рынка». */
export async function fetchDistrictAverage(city: string, rooms: number | null): Promise<DistrictAverage | null> {
  if (!city) return null
  let query = getSupabase()
    .from('apartments')
    .select('price')
    .eq('is_active', true)
    .eq('city', city)
    .eq('price_unit', 'month')
    .gt('price', 0)
    .limit(200)
  if (rooms !== null && rooms !== undefined) query = query.eq('rooms', rooms)
  const { data, error } = await query
  if (error) throw error
  const prices = ((data ?? []) as { price: number | string }[])
    .map((row) => Number(row.price))
    .filter((value) => Number.isFinite(value) && value > 0)
  if (prices.length < 5) return null
  // Медиана устойчивее среднего: одно объявление за 9 000 BYN не сдвигает картину.
  const sorted = [...prices].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
  return { average: Math.round(median), count: prices.length }
}
