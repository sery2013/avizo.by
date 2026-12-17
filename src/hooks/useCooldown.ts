import { useCallback, useEffect, useRef, useState } from 'react'

/** Отсчёт для кнопок «отправить снова»: сервер всё равно держит паузу 60 секунд. */
export function useCooldown(seconds = 60) {
  const [left, setLeft] = useState(0)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current) window.clearInterval(timer.current)
    }
  }, [])

  const start = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current)
    setLeft(seconds)
    timer.current = window.setInterval(() => {
      setLeft((value) => {
        if (value <= 1) {
          if (timer.current) window.clearInterval(timer.current)
          return 0
        }
        return value - 1
      })
    }, 1000)
  }, [seconds])

  return { left, start, active: left > 0 }
}
