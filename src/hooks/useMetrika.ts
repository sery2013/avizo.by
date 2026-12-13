import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useSiteSettings } from './useSiteSettings'

type YmFunction = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number }

declare global {
  interface Window {
    ym?: YmFunction
    citypulseMetrikaId?: string
  }
}

const SCRIPT_ID = 'citypulse-metrika'

/** Подключает счётчик Яндекс.Метрики, если его номер задан в админке. */
export function useMetrika() {
  const { settings } = useSiteSettings()
  const location = useLocation()
  const counterId = (settings?.metrika_id ?? '').replace(/\D/g, '')

  useEffect(() => {
    if (!counterId) return
    window.citypulseMetrikaId = counterId

    if (!window.ym) {
      const stub: YmFunction = (...args: unknown[]) => {
        stub.a ??= []
        stub.a.push(args)
      }
      stub.l = Date.now()
      window.ym = stub
    }

    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script')
      script.id = SCRIPT_ID
      script.async = true
      script.src = 'https://mc.yandex.ru/metrika/tag.js'
      document.head.appendChild(script)
    }

    window.ym(Number(counterId), 'init', {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
      webvisor: true,
    })
  }, [counterId])

  useEffect(() => {
    if (!counterId || !window.ym) return
    window.ym(Number(counterId), 'hit', window.location.href, {
      title: document.title,
      referer: document.referrer,
    })
  }, [counterId, location.pathname, location.search])
}
