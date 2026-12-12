import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { unreadCount } from '../lib/messages'
import { useAuth } from './useAuth'
import { MESSAGE_EVENT } from './MessageNotifications'

export function useUnreadMessages(): number {
  const { user } = useAuth()
  const location = useLocation()
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!user) {
      setCount(0)
      return
    }
    let active = true
    const load = () =>
      unreadCount()
        .then((value) => {
          if (active) setCount(value)
        })
        .catch(() => undefined)

    void load()
    const timer = window.setInterval(load, 45_000)
    const onEvent = () => void load()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    window.addEventListener(MESSAGE_EVENT, onEvent)
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener(MESSAGE_EVENT, onEvent)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [user, location.pathname])

  return count
}
