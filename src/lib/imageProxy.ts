const WATERMARK_HOSTS = ['posutki.by', 'anika.by']
const WATERMARK_SOURCES = new Set(['posutki', 'anika'])

export type ImageVariant = 'thumb' | 'detail'

const SIZES: Record<ImageVariant, { w: number; h: number; q: number }> = {
  thumb: { w: 450, h: 270, q: 80 },
  detail: { w: 900, h: 540, q: 82 },
}

// Разные ширины под экраны телефонов и десктопа: телефон не тянет кадр 1600px.
const WIDTHS: Record<ImageVariant, number[]> = {
  thumb: [240, 360, 480, 720],
  detail: [480, 720, 1080],
}

const DEFAULT_WIDTH: Record<ImageVariant, number> = { thumb: 480, detail: 900 }

// posutki.by и anika.by кладут логотип в нижнюю полосу кадра. wsrv.nl отдаёт
// кадр 5:3, обрезанный по верхнему краю, поэтому эта полоса не попадает в вывод.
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
  const { w, h, q } = SIZES[variant]
  const params = new URLSearchParams({ url, output: 'webp', q: String(q) })
  if (watermark) {
    params.set('w', String(w))
    params.set('h', String(h))
    params.set('fit', 'cover')
    params.set('a', 'top')
  } else {
    params.set('w', String(width))
  }
  return `https://wsrv.nl/?${params.toString()}`
}

export function proxiedImageUrl(url: string, variant: ImageVariant = 'thumb', source?: string | null): string {
  if (!url || !isRemote(url)) return url
  return buildProxyUrl(url, DEFAULT_WIDTH[variant], variant, isWatermarkImage(url, source))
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
