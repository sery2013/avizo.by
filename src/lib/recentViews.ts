import type { FeedEntry } from './types'
import { cardInfo } from './cardInfo'

const KEY = 'avizo-recent-views'
const LIMIT = 12

export interface RecentView {
  kind: FeedEntry['kind']
  id: string
  title: string
  city: string
  photo: string | null
  price: string
  at: number
}

function read(): RecentView[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (row): row is RecentView =>
        !!row && typeof row.id === 'string' && typeof row.kind === 'string' && typeof row.at === 'number',
    )
  } catch {
    return []
  }
}

function write(rows: RecentView[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(KEY, JSON.stringify(rows))
  } catch {
    // Приватный режим и переполненное хранилище: история просто не сохранится.
  }
}

export function rememberView(entry: FeedEntry): void {
  const card = cardInfo(entry)
  const row: RecentView = {
    kind: entry.kind,
    id: entry.item.id,
    title: card.title,
    city: card.city,
    photo: card.photo,
    price: card.price,
    at: Date.now(),
  }
  const rest = read().filter((item) => !(item.kind === row.kind && item.id === row.id))
  write([row, ...rest].slice(0, LIMIT))
}

export function readRecentViews(): RecentView[] {
  return read()
}

export function clearRecentViews(): void {
  write([])
}
