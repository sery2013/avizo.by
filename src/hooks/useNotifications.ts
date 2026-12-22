import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { playChime } from '../lib/notify'
import { countUnreadNotifications, fetchNotifications, REPORTS_EVENT } from '../lib/reports'
import { getSupabase } from '../lib/supabase'
import type { AppNotification } from '../lib/types'
import { useAuth } from './useAuth'
import { useSiteSettings } from './useSiteSettings'

export function useNotifications() {
  const { user } = useAuth()
  const { settings } = useSiteSettings()
  const soundEnabled = settings?.notify_sound_enabled ?? true
  const location = useLocation()
  const previousCount = useRef<number | null>(null)
  const [count, setCount] = useState(0)
  const [items, setItems] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!user) {
      previousCount.current = null
      setCount(0)
      setItems([])
      return
    }
    setLoading(true)
    try {
      const [nextCount, nextItems] = await Promise.all([countUnreadNotifications(), fetchNotifications()])
      setCount(nextCount)
      setItems(nextItems)
      const previous = previousCount.current
      previousCount.current = nextCount
      if (soundEnabled && previous !== null && nextCount > previous) playChime()
    } catch {
      /* тихо: уведомления не должны ломать шапку */
    } finally {
      setLoading(false)
    }
  }, [user, soundEnabled])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), 20_000)
    const onEvent = () => void load()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    window.addEventListener(REPORTS_EVENT, onEvent)
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)

    let channel: ReturnType<ReturnType<typeof getSupabase>['channel']> | null = null
    if (user) {
      const client = getSupabase()
      channel = client
        .channel(`notifications-${user.id}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
          () => void load(),
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
          () => void load(),
        )
        .subscribe()
    }

    return () => {
      window.clearInterval(timer)
      window.removeEventListener(REPORTS_EVENT, onEvent)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
      if (channel) void getSupabase().removeChannel(channel)
    }
  }, [load, location.pathname])

  return { count, items, loading, reload: load }
}
