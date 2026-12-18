import { useEffect, useState } from 'react'

/** Плашка, когда пропала сеть: приложение уже открыто, но данные не грузятся. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && !navigator.onLine)

  useEffect(() => {
    const goOnline = () => setOffline(false)
    const goOffline = () => setOffline(true)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  if (!offline) return null

  return (
    <div className="offline-banner" role="alert">
      <span>Нет подключения к интернету. Проверьте сеть и попробуйте снова.</span>
      <button type="button" onClick={() => window.location.reload()}>
        Повторить
      </button>
    </div>
  )
}
