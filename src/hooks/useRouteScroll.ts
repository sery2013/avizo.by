import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

const PREFIX = 'avizo.scroll.v2.'

interface SavedScroll {
  path: string
  y: number
}

function read(key: string): SavedScroll | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<SavedScroll>
    if (!value || typeof value.path !== 'string' || typeof value.y !== 'number') return null
    return { path: value.path, y: value.y }
  } catch {
    return null
  }
}

function write(key: string, value: SavedScroll) {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // приватный режим: позицию не запомнить, на работу это не влияет
  }
}

/**
 * Возврат на прежнее место при кнопке «назад» и после перезагрузки.
 * Позиция привязана к адресу, поэтому чужое значение на новую страницу не попадает.
 * Если человек начал листать сам, восстановление сразу прекращается.
 */
export function useRouteScroll() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const pathnameRef = useRef(location.pathname)
  const path = `${location.pathname}${location.search}`

  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        write(location.key, { path, y: window.scrollY })
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [location.key, path])

  useEffect(() => {
    const pathChanged = pathnameRef.current !== location.pathname
    pathnameRef.current = location.pathname

    const saved = navigationType === 'POP' ? read(location.key) : null
    if (saved && saved.path === path && saved.y > 0) {
      let cancelled = false
      const stop = () => {
        cancelled = true
      }
      const events: Array<[string, EventListener]> = [
        ['wheel', stop],
        ['touchstart', stop],
        ['keydown', stop],
      ]
      for (const [name, handler] of events) {
        window.addEventListener(name, handler, { passive: true, once: true })
      }
      let tries = 0
      const tick = () => {
        if (cancelled) return
        if (Math.abs(window.scrollY - saved.y) <= 2) return
        window.scrollTo({ top: saved.y })
        tries += 1
        if (tries < 30) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
      return () => {
        for (const [name, handler] of events) window.removeEventListener(name, handler)
      }
    }

    if (pathChanged) window.scrollTo({ top: 0 })
  }, [location.key, location.pathname, path, navigationType])
}
