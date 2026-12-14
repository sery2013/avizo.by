import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './useAuth'
import {
  fetchSavedSearchCounts,
  fetchSavedSearches,
  type SavedSearch,
} from '../lib/savedSearches'

export interface SavedSearchRow {
  search: SavedSearch
  count: number
}

/** Подборки пользователя и число новых объявлений в каждой. */
export function useSavedSearches() {
  const { user } = useAuth()
  const [rows, setRows] = useState<SavedSearchRow[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!user) {
      setRows([])
      setLoading(false)
      return
    }
    try {
      const [searches, counts] = await Promise.all([fetchSavedSearches(), fetchSavedSearchCounts()])
      setRows(searches.map((search) => ({ search, count: counts[search.id] ?? 0 })))
    } catch {
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    if (!user) return
    const timer = window.setInterval(() => void reload(), 90_000)
    const onFocus = () => void reload()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [reload, user])

  return { rows, loading, reload }
}
