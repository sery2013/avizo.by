import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const KEY = (key: string) => `avizo.scroll.${key}`

function saveScroll(key: string) {
  try {
    sessionStorage.setItem(KEY(key), String(window.scrollY))
  } catch {
    // приватный режим: позицию не запомнить, на работу это не влияет
  }
}

/**
 * Возврат на прежнее место при кнопке «назад» и прокрутка наверх при обычном переходе.
 * Страницы грузят данные после отрисовки, поэтому позиция выставляется несколько кадров подряд.
 */
export function useRouteScroll() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const pathnameRef = useRef(location.pathname)

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        saveScroll(location.key)
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [location.key])

  useEffect(() => {
    const pathChanged = pathnameRef.current !== location.pathname
    pathnameRef.current = location.pathname
    if (navigationType === 'POP') {
      let saved = 0
      try {
        saved = Number(sessionStorage.getItem(KEY(location.key)) ?? 0) || 0
      } catch {
        saved = 0
      }
      if (saved > 0) {
        let tries = 0
        const tick = () => {
          window.scrollTo({ top: saved })
          tries += 1
          if (tries < 12 && Math.abs(window.scrollY - saved) > 4) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
        return
      }
    }
    if (pathChanged) window.scrollTo({ top: 0 })
  }, [location.key, location.pathname, navigationType])
}
