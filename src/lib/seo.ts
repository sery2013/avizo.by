import { useEffect } from 'react'

// При переезде на свой домен меняется только эта строка (и адреса в index.html, robots.txt, seo.mjs).
export const SITE_URL = 'https://sery2013.github.io/avizo.by'
export const SITE_NAME = 'Avizo BY'

/** Путь страницы без префикса площадки: «/avizo.by/city/minsk» → «/city/minsk». */
function pagePath(): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '')
  const full = window.location.pathname
  return base && full.startsWith(base) ? full.slice(base.length) : full
}

interface SeoOptions {
  title: string
  description?: string
  path?: string
  image?: string | null
  noindex?: boolean
  jsonLd?: Record<string, unknown> | null
}

function upsertMeta(attribute: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attribute, key)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

export function useSeo({ title, description, path, image, noindex, jsonLd }: SeoOptions) {
  useEffect(() => {
    document.title = title
    if (description) {
      upsertMeta('name', 'description', description)
      upsertMeta('property', 'og:description', description)
    }
    upsertMeta('property', 'og:title', title)
    upsertMeta('name', 'robots', noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large')

    const url = `${SITE_URL}${path || pagePath()}`
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = url
    upsertMeta('property', 'og:url', url)

    if (image) {
      upsertMeta('property', 'og:image', image)
      upsertMeta('name', 'twitter:image', image)
    }

    let script: HTMLScriptElement | null = null
    if (jsonLd) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.dataset.seo = 'page'
      script.textContent = JSON.stringify(jsonLd)
      document.head.appendChild(script)
    }

    return () => {
      script?.remove()
    }
  }, [title, description, path, image, noindex, jsonLd])
}
