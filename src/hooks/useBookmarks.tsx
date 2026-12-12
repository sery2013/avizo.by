import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ItemType } from '../lib/types'
import { useAuth } from './useAuth'
import { isSupabaseConfigured } from '../lib/supabase'
import { addBookmark, fetchBookmarks, removeBookmark, syncBookmarks } from '../lib/queries'

const STORAGE_KEY = 'citypulse:bookmarks:v1'

export interface LocalBookmark {
  item_type: ItemType
  item_id: string
  created_at: string
}

interface BookmarksContextValue {
  items: LocalBookmark[]
  count: number
  isSaved: (type: ItemType, id: string) => boolean
  toggle: (type: ItemType, id: string) => Promise<void>
  refresh: () => Promise<void>
}

const BookmarksContext = createContext<BookmarksContextValue | null>(null)

function readLocal(): LocalBookmark[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is LocalBookmark =>
        typeof item?.item_id === 'string' &&
        (item?.item_type === 'apartment' || item?.item_type === 'service' || item?.item_type === 'deal'),
    )
  } catch {
    return []
  }
}

function writeLocal(items: LocalBookmark[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 500)))
  } catch {
    /* localStorage может быть переполнен или недоступен */
  }
}

export function BookmarksProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [items, setItems] = useState<LocalBookmark[]>(() => readLocal())

  const persist = useCallback((next: LocalBookmark[]) => {
    setItems(next)
    writeLocal(next)
  }, [])

  const refresh = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      const local = readLocal()
      setItems(local)
      return
    }
    const remote = await fetchBookmarks(user.id)
    const mapped: LocalBookmark[] = remote.map((bookmark) => ({
      item_type: bookmark.item_type,
      item_id: bookmark.item_id,
      created_at: bookmark.created_at,
    }))
    persist(mapped)
  }, [persist, user])

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let cancelled = false

    async function run() {
      if (user) {
        const guest = readLocal()
        if (guest.length) {
          try {
            await syncBookmarks(user.id, guest)
          } catch (error) {
            console.warn('bookmarks sync failed:', error)
          }
        }
        const remote = await fetchBookmarks(user.id)
        if (cancelled) return
        const mapped: LocalBookmark[] = remote.map((bookmark) => ({
          item_type: bookmark.item_type,
          item_id: bookmark.item_id,
          created_at: bookmark.created_at,
        }))
        setItems(mapped)
        writeLocal(mapped)
      } else {
        setItems(readLocal())
      }
    }

    run().catch((error) => console.warn('bookmarks load failed:', error))
    return () => {
      cancelled = true
    }
  }, [user])

  const isSaved = useCallback(
    (type: ItemType, id: string) => items.some((item) => item.item_type === type && item.item_id === id),
    [items],
  )

  const toggle = useCallback(
    async (type: ItemType, id: string) => {
      const exists = items.some((item) => item.item_type === type && item.item_id === id)
      const previous = items
      const next = exists
        ? items.filter((item) => !(item.item_type === type && item.item_id === id))
        : [{ item_type: type, item_id: id, created_at: new Date().toISOString() }, ...items]
      persist(next)

      if (!user || !isSupabaseConfigured) return

      try {
        if (exists) await removeBookmark(user.id, type, id)
        else await addBookmark(user.id, type, id)
      } catch (error) {
        console.warn('bookmark sync failed:', error)
        persist(previous)
        throw error
      }
    },
    [items, persist, user],
  )

  const value = useMemo(
    () => ({ items, count: items.length, isSaved, toggle, refresh }),
    [items, isSaved, toggle, refresh],
  )

  return <BookmarksContext.Provider value={value}>{children}</BookmarksContext.Provider>
}

export function useBookmarks(): BookmarksContextValue {
  const context = useContext(BookmarksContext)
  if (!context) throw new Error('useBookmarks must be used inside BookmarksProvider')
  return context
}
