const WATERMARK_HOSTS = ['posutki.by', 'anika.by', 'domovita.by']
const WATERMARK_SOURCES = new Set(['posutki', 'anika', 'domovita'])

export type ImageVariant = 'thumb' | 'detail'

const QUALITY: Record<ImageVariant, number> = { thumb: 80, detail: 82 }

// Разные ширины под экраны телефонов и десктопа: телефон не тянет кадр 1600px.
const WIDTHS: Record<ImageVariant, number[]> = {
  thumb: [240, 360, 480, 720],
  detail: [480, 720, 1080],
}

const DEFAULT_WIDTH: Record<ImageVariant, number> = { thumb: 480, detail: 900 }

// posutki.by, anika.by и domovita.by кладут логотип в нижнюю полосу кадра.
// Отрезаем нижние 15% и оставляем остальное как есть: кадр не перекраивается,
// а полоса с чужим логотипом не попадает в вывод.
const WATERMARK_KEEP_HEIGHT = '85%'

export function isWatermarkImage(url: string, source?: string | null): boolean {
  if (source && WATERMARK_SOURCES.has(source)) return true
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    return WATERMARK_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))
  } catch {
    return false
  }
}

function isRemote(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

function buildProxyUrl(url: string, width: number, variant: ImageVariant, watermark: boolean): string {
  const params = new URLSearchParams({ url, output: 'webp', q: String(QUALITY[variant]), w: String(width) })
  if (watermark) {
    params.set('cx', '0')
    params.set('cy', '0')
    params.set('cw', '100%')
    params.set('ch', WATERMARK_KEEP_HEIGHT)
  }
  return `https://wsrv.nl/?${params.toString()}`
}

function buildSocialUrl(url: string, watermark: boolean): string {
  const params = new URLSearchParams({ url, output: 'jpg', q: '82', w: '1200' })
  if (watermark) {
    params.set('cx', '0')
    params.set('cy', '0')
    params.set('cw', '100%')
    params.set('ch', WATERMARK_KEEP_HEIGHT)
  }
  return `https://wsrv.nl/?${params.toString()}`
}

export function proxiedImageUrl(url: string, variant: ImageVariant = 'thumb', source?: string | null): string {
  if (!url || !isRemote(url)) return url
  return buildProxyUrl(url, DEFAULT_WIDTH[variant], variant, isWatermarkImage(url, source))
}

/**
 * Картинка для превью ссылки (Telegram, WhatsApp, ВК). Отдаём jpg шириной 1200:
 * мессенджеры не любят webp, а полоса с чужим логотипом в превью тоже не нужна.
 */
export function socialImageUrl(url: string, source?: string | null): string {
  if (!url || !isRemote(url)) return url
  return buildSocialUrl(url, isWatermarkImage(url, source))
}

/** Список вариантов ширины: браузер сам выберет самый лёгкий под экран. */
export function proxiedImageSrcSet(url: string, variant: ImageVariant = 'thumb', source?: string | null): string | undefined {
  if (!url || !isRemote(url)) return undefined
  if (isWatermarkImage(url, source)) return undefined
  return WIDTHS[variant]
    .map((width) => `${buildProxyUrl(url, width, variant, false)} ${width}w`)
    .join(', ')
}

export const IMAGE_SIZES: Record<ImageVariant, string> = {
  thumb: '(min-width: 1024px) 360px, (min-width: 640px) 45vw, 100vw',
  detail: '100vw',
}
