import { useState } from 'react'
import type { ImgHTMLAttributes, ReactNode } from 'react'
import { ImageOff } from 'lucide-react'
import { cn } from '../lib/utils'

interface SafeImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  fallback?: ReactNode
  fallbackLabel?: string
}

// Фото у объявлений лежат на чужих CDN: объявление могут удалить, а картинку -
// закрыть от хотлинка. Поэтому ошибка загрузки показывает заглушку, а Referer
// не отправляется, чтобы не попадать под блокировку по источнику.
export function SafeImage({ src, alt, className, fallback, fallbackLabel = 'Фото недоступно', ...rest }: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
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
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setFailedSrc(src)}
      {...rest}
    />
  )
}
