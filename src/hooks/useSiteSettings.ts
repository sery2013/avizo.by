import { useEffect, useState } from 'react'
import { fetchSiteSettings } from '../lib/queries'
import type { SiteSettings } from '../lib/types'

const STORAGE_KEY = 'avizo.siteSettings.v1'

// Настройки кэшируем в браузере: после перезагрузки страница рисуется сразу,
// без полноэкранной заглушки, поэтому место, где стоял человек, не съезжает.
function readCache(): SiteSettings | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as SiteSettings | null
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

function writeCache(value: SiteSettings | null) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // приватный режим: обойдёмся без кэша
  }
}

let cache: SiteSettings | null = readCache()
let pending: Promise<SiteSettings | null> | null = null

export function clearSiteSettingsCache() {
  cache = null
  pending = null
  writeCache(null)
}

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings | null>(cache)
  const [loading, setLoading] = useState(!cache)

  useEffect(() => {
    let active = true
    if (cache) {
      setSettings(cache)
      setLoading(false)
    }
    // Кэш показывает страницу сразу, но настройки всё равно перечитываем:
    // иначе правки из админки не доезжают до посетителей с прошлым кэшем.
    pending ??= fetchSiteSettings().catch(() => null)
    void pending.then((value) => {
      if (value) {
        cache = value
        writeCache(value)
      }
      if (!active) return
      if (value) setSettings(value)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return { settings, loading }
}
