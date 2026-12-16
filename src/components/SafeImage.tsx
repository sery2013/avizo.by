import { useEffect, useRef, useState } from 'react'
import type { ImgHTMLAttributes, ReactNode } from 'react'
import { ImageOff } from 'lucide-react'
import { cn } from '../lib/utils'
import { IMAGE_SIZES, proxiedImageSrcSet, proxiedImageUrl } from '../lib/imageProxy'
import type { ImageVariant } from '../lib/imageProxy'

interface SafeImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  fallback?: ReactNode
  fallbackLabel?: string
  variant?: ImageVariant
  source?: string | null
}

// Фото у объявлений лежат на чужих CDN: объявление могут удалить, а картинку -
// закрыть от хотлинка. Поэтому ошибка загрузки показывает заглушку, а Referer
// не отправляется, чтобы не попадать под блокировку по источнику.
export function SafeImage({
  src,
  alt,
  className,
  fallback,
  fallbackLabel = 'Фото недоступно',
  variant = 'thumb',
  source,
  ...rest
}: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const [useOriginal, setUseOriginal] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const imgRef = useRef<HTMLImageElement | null>(null)
  useEffect(() => {
    setUseOriginal(false)
    setLoaded(false)
  }, [src, variant, source])
  // Картинка из кеша успевает загрузиться до подписки на onLoad: иначе она осталась бы прозрачной.
  useEffect(() => {
    const node = imgRef.current
    if (node?.complete && node.naturalWidth > 0) setLoaded(true)
  })

  if (!src || failedSrc === src) {
    if (fallback) return <>{fallback}</>
    return (
      <span
        role="img"
        aria-label={alt || fallbackLabel}
        className={cn('flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400', className)}
      >
        <ImageOff size={20} />
        <span className="px-2 text-center text-[10px] font-medium leading-tight">{fallbackLabel}</span>
      </span>
    )
  }
  const displaySrc = useOriginal ? src : proxiedImageUrl(src, variant, source)
  const srcSet = useOriginal ? undefined : proxiedImageSrcSet(src, variant, source)
  return (
    <img
      ref={imgRef}
      src={displaySrc}
      srcSet={srcSet}
      sizes={srcSet ? IMAGE_SIZES[variant] : undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={cn(className, 'transition-opacity duration-300', loaded ? 'opacity-100' : 'opacity-0')}
      onLoad={() => setLoaded(true)}
      onError={() => {
        if (!useOriginal && displaySrc !== src) setUseOriginal(true)
        else setFailedSrc(src)
      }}
      {...rest}
    />
  )
}
