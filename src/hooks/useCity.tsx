import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { ALL_CITIES, CITIES } from '../lib/constants'

const STORAGE_KEY = 'citypulse:city'

interface CityContextValue {
  city: string
  setCity: (city: string) => void
}

const CityContext = createContext<CityContextValue | null>(null)

function readCity(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && (CITIES as readonly string[]).includes(saved)) return saved
  } catch {
    /* localStorage может быть недоступен */
  }
  return ALL_CITIES
}

export function CityProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState<string>(() => readCity())

  const setCity = useCallback((next: string) => {
    setCityState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo(() => ({ city, setCity }), [city, setCity])
  return <CityContext.Provider value={value}>{children}</CityContext.Provider>
}

export function useCity(): CityContextValue {
  const context = useContext(CityContext)
  if (!context) throw new Error('useCity must be used inside CityProvider')
  return context
}
