const KEY = 'avizo-recent-searches'
const LIMIT = 8

export function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string').slice(0, LIMIT) : []
  } catch {
    return []
  }
}

function write(list: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, LIMIT)))
  } catch {
    // приватный режим: история просто не сохранится
  }
}

export function addRecentSearch(value: string): void {
  const text = value.trim()
  if (text.length < 2) return
  const list = readRecentSearches().filter((item) => item.toLowerCase() !== text.toLowerCase())
  write([text, ...list])
}

export function removeRecentSearch(value: string): void {
  write(readRecentSearches().filter((item) => item !== value))
}

export function clearRecentSearches(): void {
  write([])
}
