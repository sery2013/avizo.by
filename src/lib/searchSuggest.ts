import { categoriesForTab } from './constants'
import type { TabKey } from './types'

const HOME_PHRASES = ['посуточно', 'мебель', 'собственник', 'у метро', 'длительный срок', 'студия', 'ремонт', 'животные']

export interface Suggestion {
  text: string
  recent: boolean
}

function popularPhrases(tab?: TabKey): string[] {
  if (tab === 'masters' || tab === 'services' || tab === 'deals') {
    return categoriesForTab(tab).slice(0, 6).map((category) => category.label)
  }
  return HOME_PHRASES
}

export function buildSuggestions(query: string, recents: string[], tab?: TabKey): Suggestion[] {
  const q = query.trim().toLowerCase()
  const matchedRecents = recents
    .filter((item) => !q || item.toLowerCase().includes(q))
    .slice(0, 4)
  const matchedPhrases = popularPhrases(tab)
    .filter((phrase) => (!q || phrase.toLowerCase().includes(q)) && !matchedRecents.includes(phrase))
    .slice(0, 6)

  return [
    ...matchedRecents.map((text) => ({ text, recent: true })),
    ...matchedPhrases.map((text) => ({ text, recent: false })),
  ]
}
