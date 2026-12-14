const WATERMARK_HOSTS = ['posutki.by', 'anika.by']
const WATERMARK_SOURCES = new Set(['posutki', 'anika'])

export type ImageVariant = 'thumb' | 'detail'

const SIZES: Record<ImageVariant, { w: number; h: number; q: number }> = {
  thumb: { w: 450, h: 270, q: 80 },
  detail: { w: 900, h: 540, q: 82 },
}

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

export function proxiedImageUrl(url: string, variant: ImageVariant = 'thumb', source?: string | null): string {
  if (!url || !isWatermarkImage(url, source)) return url
  const { w, h, q } = SIZES[variant]
  const params = new URLSearchParams({
    url,
    w: String(w),
    h: String(h),
    fit: 'cover',
    a: 'top',
    output: 'webp',
    q: String(q),
  })
  return `https://wsrv.nl/?${params.toString()}`
}
