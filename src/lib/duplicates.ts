import { getSupabase } from './supabase'

export interface DuplicateHit {
  id: string
  title: string
  city: string
  price: number
  area: number | null
  rooms: number | null
  source: string | null
  createdAt: string
  similarity: number
}

/**
 * Похожие активные объявления: город, цена ±15%, комнаты, площадь.
 * Проверка не блокирует публикацию: это предупреждение автору.
 */
export async function findDuplicates(input: {
  city: string
  price: number | null
  rooms: number | null
  area: number | null
}): Promise<DuplicateHit[]> {
  const { city, price, rooms, area } = input
  if (!city.trim()) return []

  let query = getSupabase()
    .from('apartments')
    .select('id,title,city,price,area,rooms,source,created_at')
    .eq('is_active', true)
    .eq('city', city.trim())

  if (price && price > 0) {
    query = query.gte('price', Math.round(price * 0.85)).lte('price', Math.round(price * 1.15))
  }
  if (rooms !== null) query = query.eq('rooms', rooms)

  const { data, error } = await query.order('created_at', { ascending: false }).limit(8)
  if (error) throw error

  const rows = (data ?? []) as {
    id: string
    title: string
    city: string
    price: number
    area: number | null
    rooms: number | null
    source: string | null
    created_at: string
  }[]

  return rows
    .map((row) => {
      let score = 40
      if (price && price > 0) {
        const diff = Math.abs(Number(row.price) - price) / price
        score += Math.round((1 - Math.min(diff, 1)) * 30)
      }
      if (rooms !== null && row.rooms === rooms) score += 15
      if (area && row.area) {
        const diff = Math.abs(Number(row.area) - area) / area
        score += Math.round((1 - Math.min(diff, 1)) * 15)
      }
      return {
        id: row.id,
        title: row.title,
        city: row.city,
        price: Number(row.price),
        area: row.area === null ? null : Number(row.area),
        rooms: row.rooms,
        source: row.source,
        createdAt: row.created_at,
        similarity: Math.min(99, score),
      }
    })
    .sort((a, b) => b.similarity - a.similarity)
}
