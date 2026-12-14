import { categoriesForTab } from './constants'
import type { TabKey } from './types'

/** Предустановленный фильтр из адреса: /city/gomel/apartments/1-komnatnye. */
export interface FeedPreset {
  slug: string
  rooms?: number
  category?: string
}

export function parsePreset(sub: string | undefined, tab: TabKey): FeedPreset | undefined {
  if (!sub) return undefined

  const rooms = sub.match(/^([1-3])-komnatnye$/)
  if (rooms && tab === 'home') return { slug: sub, rooms: Number(rooms[1]) }

  if (tab === 'masters' || tab === 'services') {
    const known = categoriesForTab(tab).some((item) => item.value === sub)
    if (known) return { slug: sub, category: sub }
  }

  return undefined
}

/** Подпись для заголовка вкладки: «1-комнатная квартира», «Сантехника». */
export function presetLabel(preset: FeedPreset, tab: TabKey): string {
  if (preset.rooms) return `${preset.rooms}-комнатная квартира`
  return categoriesForTab(tab).find((item) => item.value === preset.category)?.label ?? ''
}
