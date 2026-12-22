import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { countUnreadNotifications, fetchNotifications, REPORTS_EVENT } from '../lib/reports'
import type { AppNotification } from '../lib/types'
import { useAuth } from './useAuth'

export function useNotifications() {
  const { user } = useAuth()
  const location = useLocation()
  const [count, setCount] = useState(0)
  const [items, setItems] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!user) {
      setCount(0)
      setItems([])
      return
    }
    setLoading(true)
    try {
      const [nextCount, nextItems] = await Promise.all([countUnreadNotifications(), fetchNotifications()])
      setCount(nextCount)
      setItems(nextItems)
    } catch {
      /* тихо: уведомления не должны ломать шапку */
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), 45_000)
    const onEvent = () => void load()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    window.addEventListener(REPORTS_EVENT, onEvent)
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener(REPORTS_EVENT, onEvent)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load, location.pathname])

  return { count, items, loading, reload: load }
}
