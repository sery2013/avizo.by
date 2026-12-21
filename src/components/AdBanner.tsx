import { useEffect, useState } from 'react'
import { fetchBanner, registerAdClick } from '../lib/queries'
import type { Ad, BannerSlot } from '../lib/types'
import { cn } from '../lib/utils'
import { useCity } from '../hooks/useCity'

/** Рекламный баннер: «top» — над лентой последних объявлений, «side» — в левой колонке. */
export function AdBanner({ slot }: { slot: BannerSlot }) {
  const { city } = useCity()
  const [ad, setAd] = useState<Ad | null>(null)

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

  if (!ad?.image_url) return null

  const picture = (
    <img
      src={ad.image_url}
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
      <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/45 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-white/90">
        Реклама
      </span>
    </div>
  )
}
