import { useCallback, useEffect, useRef, useState } from 'react'

export const turnstileEnvKey = String(import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim()

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: Record<string, unknown>,
      ) => string
      remove: (widgetId: string) => void
    }
  }
}

let loader: Promise<void> | null = null

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Не загрузилась проверка на робота'))
      document.head.appendChild(script)
    })
  }
  return loader
}

/** Капча Cloudflare Turnstile. Без ключа в настройках просто ничего не показывает. */
export function TurnstileWidget({
  siteKey,
  onToken,
}: {
  siteKey: string
  onToken: (token: string | null) => void
}) {
  const key = siteKey.trim() || turnstileEnvKey
  const holder = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!key) return
    let widgetId: string | null = null
    let alive = true

    loadTurnstile()
      .then(() => {
        if (!alive || !holder.current || !window.turnstile) return
        widgetId = window.turnstile.render(holder.current, {
          sitekey: key,
          theme: 'light',
          language: 'ru',
          size: 'flexible',
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(null),
          'error-callback': () => onToken(null),
        })
      })
      .catch(() => {
        if (alive) setFailed(true)
      })

    return () => {
      alive = false
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [key, onToken])

  if (!key) return null
  if (failed) {
    return <p className="mt-2 text-center text-[14px] text-rose-600">Проверка на робота не загрузилась. Обновите страницу.</p>
  }
  return <div ref={holder} className="mt-2 flex justify-center" />
}

export function useTurnstileToken() {
  const [token, setToken] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const onToken = useCallback((value: string | null) => setToken(value), [])
  const reset = useCallback(() => {
    setToken(null)
    setRound((value) => value + 1)
  }, [])
  return { token, onToken, reset, round }
}
