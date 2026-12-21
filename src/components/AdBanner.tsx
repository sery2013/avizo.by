import { useEffect, useRef, useState } from 'react'
import { bannerHtmlOf, fetchBanner, registerAdClick } from '../lib/queries'
import type { Ad, BannerSlot } from '../lib/types'
import { cn } from '../lib/utils'
import { useCity } from '../hooks/useCity'

/** Рекламный баннер: «top» — над лентой последних объявлений, «side» — в левой колонке. */
export function AdBanner({ slot }: { slot: BannerSlot }) {
  const { city } = useCity()
  const [ad, setAd] = useState<Ad | null>(null)
  const htmlRef = useRef<HTMLDivElement>(null)
  const html = ad ? bannerHtmlOf(ad) : null

  useEffect(() => {
    let active = true
    void fetchBanner(slot, city)
      .then((found) => {
        if (active) setAd(found)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [slot, city])

  // Код рекламной сети приходит с <script>: innerHTML их не запускает, поэтому пересоздаём вручную.
  useEffect(() => {
    const host = htmlRef.current
    if (!host || !html) return
    host.innerHTML = html
    host.querySelectorAll('script').forEach((original) => {
      const script = document.createElement('script')
      Array.from(original.attributes).forEach((attribute) => script.setAttribute(attribute.name, attribute.value))
      script.text = original.textContent ?? ''
      original.replaceWith(script)
    })
  }, [html])

  if (!ad) return null
  if (!html && !ad.image_url) return null

  const label = (
    <span className="pointer-events-none absolute right-2 top-2 z-10 rounded-full bg-black/45 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-white/90">
      Реклама
    </span>
  )

  if (html) {
    return (
      <div className={cn('relative overflow-hidden rounded-2xl ring-1 ring-slate-900/5', slot === 'top' ? 'mt-3' : '')}>
        <div ref={htmlRef} className="ad-html-banner" />
        {label}
      </div>
    )
  }

  const picture = (
    <img
      src={ad.image_url ?? ''}
      alt={ad.title}
      loading="lazy"
      className={cn('w-full object-cover', slot === 'top' ? 'max-h-[150px]' : 'max-h-[260px]')}
    />
  )

  return (
    <div className={cn('relative overflow-hidden rounded-2xl ring-1 ring-slate-900/5', slot === 'top' ? 'mt-3' : '')}>
      {ad.link_url ? (
        <a
          href={ad.link_url}
          target="_blank"
          rel="noreferrer noopener sponsored"
          onClick={() => void registerAdClick(ad.id)}
          className="block"
        >
          {picture}
        </a>
      ) : (
        picture
      )}
      {label}
    </div>
  )
}
