import { useEffect } from 'react'
import { useSiteSettings } from '../hooks/useSiteSettings'

// При переезде на свой домен меняется только эта строка (и адреса в index.html, robots.txt, seo.mjs).
export const SITE_URL = 'https://avizo.by'
export const SITE_NAME = 'Avizo BY'

/** Значения по умолчанию для главной; админка может их переопределить. */
export const DEFAULT_TITLE = 'Avizo BY - квартиры, мастера, услуги и акции в городах Беларуси'
export const DEFAULT_DESCRIPTION =
  'Квартиры от собственников, проверенные мастера по ремонту, бытовые услуги и скидки магазинов в Минске, Гомеле, Гродно, Бресте и других городах Беларуси. Публикация объявлений бесплатна.'

/** Название сайта и мета главной страницы из админки (site_settings). */
export function useSiteMeta() {
  const { settings } = useSiteSettings()
  return {
    name: settings?.site_name?.trim() || SITE_NAME,
    title: settings?.seo_title?.trim() || DEFAULT_TITLE,
    description: settings?.seo_description?.trim() || DEFAULT_DESCRIPTION,
  }
}

/** «Avizo BY» → «Avizo» + «BY»: последнее слово красим акцентом в логотипе. */
export function splitBrand(name: string) {
  const parts = name.trim().split(/\s+/)
  if (parts.length < 2) return { lead: name.trim(), accent: '' }
  return { lead: parts.slice(0, -1).join(' '), accent: parts[parts.length - 1] }
}

/** Канонический адрес всегда со слэшем на конце: GitHub Pages иначе отвечает 301.
 *  У страниц пагинации каноническим остаётся сам номер страницы, иначе дальние
 *  страницы ленты выпадают из обхода. */
export function canonicalUrl(path: string, query = ''): string {
  const clean = path.split(/[?#]/)[0]
  const tail = !clean || clean === '/' ? '/' : `${clean.replace(/\/+$/, '')}/`
  return `${SITE_URL}${tail}${query ? `?${query}` : ''}`
}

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
  query?: string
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

/** Robots для страницы, которая может оказаться пустой: тонкий раздел не индексируем. */
export function setPageRobots(noindex: boolean) {
  upsertMeta('name', 'robots', noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large')
}

export function useSeo({ title, description, path, query, image, noindex, jsonLd }: SeoOptions) {
  useEffect(() => {
    document.title = title
    if (description) {
      upsertMeta('name', 'description', description)
      upsertMeta('property', 'og:description', description)
    }
    upsertMeta('property', 'og:title', title)
    upsertMeta('name', 'robots', noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large')

    const url = canonicalUrl(path || pagePath(), query)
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
      // Готовая страница приходит со своей разметкой: после загрузки приложения она больше не нужна.
      document.head.querySelectorAll('script[type="application/ld+json"][data-seo="page"]').forEach((node) => node.remove())
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.dataset.seo = 'page'
      script.textContent = JSON.stringify(jsonLd)
      document.head.appendChild(script)
    }

    return () => {
      script?.remove()
    }
  }, [title, description, path, query, image, noindex, jsonLd])
}
