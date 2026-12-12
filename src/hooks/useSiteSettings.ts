import { useEffect, useState } from 'react'
import { fetchSiteSettings } from '../lib/queries'
import type { SiteSettings } from '../lib/types'

let cache: SiteSettings | null = null
let pending: Promise<SiteSettings | null> | null = null

export function clearSiteSettingsCache() {
  cache = null
  pending = null
}

export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings | null>(cache)
  const [loading, setLoading] = useState(!cache)

  useEffect(() => {
    let active = true
    if (cache) {
      setSettings(cache)
      setLoading(false)
      return
    }
    pending ??= fetchSiteSettings().catch(() => null)
    void pending.then((value) => {
      cache = value
      if (!active) return
      setSettings(value)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return { settings, loading }
}
