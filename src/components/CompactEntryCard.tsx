import { Link } from 'react-router-dom'
import { Briefcase, Building2, Heart, MapPin, Percent, Star, Wrench } from 'lucide-react'
import type { FeedEntry } from '../lib/types'
import { cardInfo } from '../lib/cardInfo'
import { useBookmarks } from '../hooks/useBookmarks'
import { usePriceDrop } from '../lib/priceHistory'
import { cn } from '../lib/utils'
import { listingPath } from '../lib/slug'
import { SafeImage } from './SafeImage'

/** Заглушки-обложки из парсера: чужое фото вместо отсутствующего своего. */
export const isStockCover = (url?: string | null) => !!url && /images\.unsplash\.com/.test(url)

const KIND_ICON = {
  apartment: Building2,
  repair: Wrench,
  service: Briefcase,
  deal: Percent,
} as const

const KIND_TONE = {
  apartment: 'from-brand-500/15 to-brand-500/5 text-brand-600',
  repair: 'from-emerald-500/15 to-emerald-500/5 text-emerald-600',
  service: 'from-violet-500/15 to-violet-500/5 text-violet-600',
  deal: 'from-amber-500/15 to-amber-500/5 text-amber-600',
} as const

export function KindTile({ kind, className }: { kind: keyof typeof KIND_ICON; className?: string }) {
  const Icon = KIND_ICON[kind]
  return (
    <div className={cn('flex items-center justify-center bg-gradient-to-br', KIND_TONE[kind], className)}>
      <Icon size={30} strokeWidth={1.6} className="opacity-70" />
    </div>
  )
}

/** Компактная карточка объявления: фото слева, цена и текст справа. */
export function CompactEntryCard({ entry }: { entry: FeedEntry }) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)
  const href = listingPath(card.kind, card.id, card.title)

  return (
    <article className="card-hover gloss group relative flex h-full gap-3 overflow-hidden rounded-xl bg-white p-2.5 shadow-card ring-1 ring-slate-900/5 transition hover:ring-brand-200 active:scale-[.995] lg:min-h-[152px] lg:gap-3 lg:rounded-2xl lg:p-3">
      <Link to={href} className="photo-sheen relative shrink-0 self-center overflow-hidden rounded-lg bg-slate-100">
        {card.photo && !isStockCover(card.photo) ? (
          <SafeImage
            src={card.photo}
            alt={card.title}
            variant="thumb"
            fallback={<KindTile kind={card.kind} className="h-24 w-24 lg:h-[112px] lg:w-[112px]" />}
            className="card-hover-photo h-24 w-24 object-cover lg:h-[112px] lg:w-[112px]"
          />
        ) : (
          <KindTile kind={card.kind} className="h-24 w-24 lg:h-[112px] lg:w-[112px]" />
        )}
        {card.tag && (
          <span className="absolute left-1 top-1 max-w-[88px] truncate rounded bg-white/90 px-1 py-0.5 text-[10.5px] font-bold uppercase tracking-tight text-brand-700">
            {card.tag}
          </span>
        )}
      </Link>

      <div className="min-w-0 flex-1 pr-7">
        <div className="flex items-baseline gap-2">
          <p className="text-[18.5px] font-extrabold leading-none tracking-tight text-slate-900 lg:text-[21px]">{card.price}</p>
          {drop && (
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[12px] font-bold text-emerald-700">
              −{drop.diff}
            </span>
          )}
        </div>
        <Link to={href} className="mt-1 block line-clamp-2 text-[15px] font-semibold leading-snug text-slate-900 lg:mt-1.5 lg:text-[16px]">
          {card.title}
        </Link>
        <p className="mt-0.5 truncate text-[13px] text-slate-500 lg:mt-1 lg:text-[14px]">{card.meta.join(' · ')}</p>
        <div className="mt-1 flex items-center gap-1.5 text-[13px] text-slate-500 lg:mt-1.5 lg:text-[14px]">
          <MapPin size={11} className="shrink-0 text-slate-400" />
          <span className="truncate">{card.city}</span>
          <span className="shrink-0 text-slate-400">· {card.created}</span>
          {card.rating !== null && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-semibold text-slate-700">
              <Star size={10} className="fill-amber-400 text-amber-400" />
              {card.rating.toFixed(1)}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-label={saved ? 'Убрать из избранного' : 'В избранное'}
        onClick={() => void toggle(card.kind, card.id)}
        className={cn(
          'absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full transition active:scale-90',
          saved ? 'bg-rose-50 text-rose-500' : 'bg-slate-50 text-slate-500',
        )}
      >
        <Heart size={14} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </article>
  )
}
