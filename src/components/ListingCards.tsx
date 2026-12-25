import type { ReactNode } from 'react'
import {
  BadgeCheck,
  BedDouble,
  Building2,
  ExternalLink,
  Heart,
  MapPin,
  Ruler,
  Sparkles,
  Star,
  Tag,
  Wrench,
} from 'lucide-react'
import type { Ad, FeedEntry, ItemType } from '../lib/types'
import { categoryLabel } from '../lib/constants'
import { useBookmarks } from '../hooks/useBookmarks'
import { checkedRecently, cn, formatNumber, formatPrice, freshnessHint, isPromoted, realPhotos, safeExternalUrl, timeAgo, formatDateShort, unitLabel } from '../lib/utils'
import { usePriceDrop } from '../lib/priceHistory'
import { registerAdClick } from '../lib/queries'
import { SafeImage } from './SafeImage'
import { distanceKm, formatDistance, hasCoords, type LatLng } from '../lib/geo'

function SaveButton({ type, id }: { type: ItemType; id: string }) {
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(type, id)

  return (
    <button
      type="button"
      aria-label={saved ? 'Убрать из избранного' : 'В избранное'}
      onClick={(event) => {
        event.stopPropagation()
        void toggle(type, id)
      }}
      className={cn(
        'grid h-9 w-9 place-items-center rounded-full shadow-sm backdrop-blur transition active:scale-90',
        saved ? 'bg-white text-rose-500' : 'bg-slate-900/25 text-white hover:bg-slate-900/40',
      )}
    >
      <Heart size={17} fill={saved ? 'currentColor' : 'none'} strokeWidth={2.2} />
    </button>
  )
}

function PhotoFallback({ label, icon }: { label: string; icon?: ReactNode }) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 via-slate-50 to-brand-50">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/80 text-brand-500 shadow-sm">
        {icon ?? <Building2 size={22} />}
      </div>
      <span className="line-clamp-1 max-w-[80%] text-[13px] font-medium text-slate-400">{label}</span>
    </div>
  )
}

function VipBadge() {
  return (
    <span className="vip-badge">
      <Sparkles size={11} />
      Рекомендуем
    </span>
  )
}

interface CardProps {
  entry: FeedEntry
  onOpen: (entry: FeedEntry) => void
  near?: LatLng | null
}

/** Расстояние от пользователя до объявления - показываем, только если он разрешил геолокацию. */
function distanceLabel(near: LatLng | null | undefined, item: { lat?: number | null; lng?: number | null }): string | null {
  if (!near || !hasCoords(item)) return null
  return formatDistance(distanceKm(near, { lat: item.lat as number, lng: item.lng as number }))
}

export function ApartmentCard({ entry, onOpen, near }: CardProps) {
  const drop = usePriceDrop(entry.kind === 'apartment' ? 'apartment' : null, entry.item.id)
  if (entry.kind !== 'apartment') return null
  const item = entry.item
  const dist = distanceLabel(near, item)
  const vip = isPromoted(item)
  const cover = realPhotos(item.photos)[0]
  const roomsLabel =
    item.rooms === null || item.rooms === undefined
      ? null
      : item.rooms === 0
        ? 'Студия'
        : `${item.rooms} ${item.rooms === 1 ? 'комната' : item.rooms < 5 ? 'комнаты' : 'комнат'}`

  return (
    <article
      onClick={() => onOpen(entry)}
      className={cn(
        'card card-hover gloss group flex h-full cursor-pointer flex-col overflow-hidden transition active:scale-[.995]',
        vip && 'vip-card',
      )}
    >
      <div className="photo-sheen relative aspect-[4/3] shrink-0 overflow-hidden bg-slate-100">
        {cover ? (
          <SafeImage
            src={cover}
            alt={item.title}
            className="card-hover-photo h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            fallback={<PhotoFallback label={item.title} icon={<Building2 size={22} />} />}
          />
        ) : (
          <PhotoFallback label={item.title} icon={<Building2 size={22} />} />
        )}

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {vip && <VipBadge />}
            {item.is_owner && (
              <span className="owner-badge">
                <BadgeCheck size={11} />
                Собственник
              </span>
            )}
          </div>
          <SaveButton type="apartment" id={item.id} />
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent px-3 pb-2.5 pt-10">
          <span className="block truncate text-[21px] font-extrabold leading-none tracking-tight text-white drop-shadow min-[420px]:text-[22px]">
            {formatPrice(item.price, unitLabel(item.price_unit))}
          </span>
          {drop && (
            <span className="mt-1 flex items-center gap-1.5">
              <span className="text-[14px] font-semibold text-white/60 line-through">{formatNumber(drop.from)}</span>
              <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[12px] font-bold leading-none text-white">
                цена −{drop.percent}%
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex flex-wrap gap-1.5">
          {roomsLabel && (
            <span className="chip bg-slate-100 text-slate-600">
              <BedDouble size={12} />
              {roomsLabel}
            </span>
          )}
          {item.area && (
            <span className="chip bg-slate-100 text-slate-600">
              <Ruler size={12} />
              {item.area} м²
            </span>
          )}
          {item.floor && (
            <span className="chip bg-slate-100 text-slate-600">
              {item.floor}
              {item.total_floors ? `/${item.total_floors}` : ''} эт.
            </span>
          )}
        </div>

        <h3 className="mt-2 line-clamp-2 text-[17px] font-semibold leading-snug text-slate-900">{item.title}</h3>

        <div className="mt-auto flex items-center gap-1 pt-2 text-[14px] text-slate-500">
          <MapPin size={13} className="shrink-0 text-slate-400" />
          <span className="truncate">
            {[item.district, item.city].filter(Boolean).join(', ')}
          </span>
          <span className="shrink-0 text-slate-400">· {timeAgo(item.created_at)}</span>
          {dist && <span className="shrink-0 font-medium text-brand-600">· {dist}</span>}
          {checkedRecently(item.checked_at) && (
            <span title={freshnessHint(item.checked_at)} className="shrink-0 font-semibold text-emerald-600">
              · актуально
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

export function ServiceCard({ entry, onOpen, near }: CardProps) {
  const drop = usePriceDrop(entry.kind === 'service' ? 'service' : null, entry.item.id)
  if (entry.kind !== 'service') return null
  const item = entry.item
  const dist = distanceLabel(near, item)
  const vip = isPromoted(item)
  const cover = realPhotos(item.photos)[0]
  const tab = item.section === 'repair' ? 'masters' : 'services'

  return (
    <article
      onClick={() => onOpen(entry)}
      className={cn(
        'card gloss group flex h-full cursor-pointer flex-col overflow-hidden transition active:scale-[.995]',
        vip && 'vip-card',
      )}
    >
      <div className="photo-sheen relative aspect-[4/3] shrink-0 overflow-hidden bg-slate-100">
        {cover ? (
          <SafeImage
            src={cover}
            alt={item.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            fallback={<PhotoFallback label={item.title} icon={<Building2 size={22} />} />}
          />
        ) : (
          <PhotoFallback label={categoryLabel(tab, item.category)} icon={<Wrench size={22} />} />
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {vip && <VipBadge />}
            <span className="chip bg-white/90 text-slate-700 shadow-sm backdrop-blur">
              {categoryLabel(tab, item.category)}
            </span>
            {'is_job' in item && item.is_job && (
              <span className="chip bg-brand-600 text-white shadow-sm">Вакансия</span>
            )}
          </div>
          <SaveButton type="service" id={item.id} />
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent px-3 pb-2.5 pt-10">
          <span className="block truncate text-[21px] font-extrabold leading-none tracking-tight text-white drop-shadow min-[420px]:text-[22px]">
            {item.price_from !== null
              ? `от ${formatPrice(item.price_from, unitLabel(item.price_unit))}`
              : 'Цена по договорённости'}
          </span>
          {drop && (
            <span className="mt-1 flex items-center gap-1.5">
              <span className="text-[14px] font-semibold text-white/60 line-through">{formatNumber(drop.from)}</span>
              <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[12px] font-bold leading-none text-white">
                цена −{drop.percent}%
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="line-clamp-2 flex-1 text-[17px] font-semibold leading-snug text-slate-900">{item.title}</h3>
          {item.reviews_count > 0 && (
            <span className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[14px] font-bold text-amber-600">
              <Star size={12} fill="currentColor" strokeWidth={0} />
              {Number(item.rating).toFixed(1)}
            </span>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[14px] text-slate-500">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin size={13} className="shrink-0 text-slate-400" />
            <span className="truncate">{item.city}</span>
            {item.experience_years ? <span className="shrink-0 text-slate-400">· опыт {item.experience_years} лет</span> : null}
            {dist && <span className="shrink-0 font-medium text-brand-600">· {dist}</span>}
          </span>
          <span className="shrink-0 text-slate-400">{timeAgo(item.created_at)}</span>
        </div>
      </div>
    </article>
  )
}

/** Листовки сетей: страницы вертикальные, показываем их целиком. */
export function isFlyerSource(source: string | null | undefined) {
  return source === 'salepost' || source === 'lovesales'
}

export function DealCard({ entry, onOpen, near }: CardProps) {
  if (entry.kind !== 'deal') return null
  const item = entry.item
  const dist = distanceLabel(near, item)
  const vip = isPromoted(item)
  const cover = realPhotos(item.photos)[0]
  const flyer = isFlyerSource(item.source)

  return (
    <article
      onClick={() => onOpen(entry)}
      className={cn(
        'card gloss group flex h-full cursor-pointer flex-col overflow-hidden transition active:scale-[.995]',
        vip && 'vip-card',
      )}
    >
      <div className={cn('photo-sheen relative shrink-0 overflow-hidden', flyer ? 'aspect-[3/4] bg-white' : 'aspect-[4/3] bg-slate-100')}>
        {cover ? (
          <SafeImage
            src={cover}
            alt={item.title}
            className={cn(
              'h-full w-full transition duration-500',
              flyer ? 'object-contain' : 'object-cover group-hover:scale-[1.03]',
            )}
            fallback={<PhotoFallback label={item.place_name || item.title} icon={<Tag size={22} />} />}
          />
        ) : (
          <PhotoFallback label={item.place_name || item.title} icon={<Tag size={22} />} />
        )}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {item.discount && (
              <span className="chip bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-sm">
                <Tag size={11} />
                {item.discount}
              </span>
            )}
            {vip && <VipBadge />}
          </div>
          <SaveButton type="deal" id={item.id} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {item.place_name && (
              <p className="truncate text-[13px] font-semibold uppercase tracking-wide text-slate-400">
                {item.place_name}
              </p>
            )}
            <h3 className="mt-0.5 line-clamp-2 text-[17px] font-semibold leading-snug text-slate-900">{item.title}</h3>
          </div>
          {item.reviews_count > 0 && (
            <span className="flex shrink-0 items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[14px] font-bold text-amber-600">
              <Star size={12} fill="currentColor" strokeWidth={0} />
              {Number(item.rating).toFixed(1)}
            </span>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[14px] text-slate-500">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin size={13} className="shrink-0 text-slate-400" />
            <span className="truncate">{item.city}</span>
            {dist && <span className="shrink-0 font-medium text-brand-600">· {dist}</span>}
          </span>
          {item.valid_until ? (
            <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[13px] font-medium text-emerald-700">
              до {formatDateShort(item.valid_until)}
            </span>
          ) : (
            <span className="shrink-0 text-slate-400">{timeAgo(item.created_at)}</span>
          )}
        </div>
      </div>
    </article>
  )
}

export function EntryCard({ entry, onOpen, near }: CardProps) {
  if (entry.kind === 'apartment') return <ApartmentCard entry={entry} onOpen={onOpen} near={near} />
  if (entry.kind === 'service') return <ServiceCard entry={entry} onOpen={onOpen} near={near} />
  return <DealCard entry={entry} onOpen={onOpen} near={near} />
}

export function AdFeedCard({ ad }: { ad: Ad }) {
  const link = safeExternalUrl(ad.link_url)

  const handleClick = async () => {
    await registerAdClick(ad.id)
    if (link) window.open(link, '_blank', 'noopener,noreferrer')
  }

  return (
    <article
      onClick={() => void handleClick()}
      className="card cursor-pointer overflow-hidden ring-1 ring-amber-200/80 transition active:scale-[.995]"
    >
      <div className="relative aspect-[16/8] overflow-hidden bg-slate-100">
        {ad.image_url ? (
          <img src={ad.image_url} alt={ad.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-amber-100 via-white to-brand-50" />
        )}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-2.5">
          <span className="chip bg-white/85 text-[12px] uppercase tracking-wide text-slate-500 backdrop-blur">
            {ad.link_url ? 'Партнёр' : 'Реклама'}
          </span>
          <span className="chip bg-slate-900/50 text-white backdrop-blur">
            <MapPin size={10} />
            {ad.city}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <h3 className="truncate text-[16.5px] font-semibold text-slate-900">{ad.title}</h3>
          {ad.description && <p className="mt-0.5 line-clamp-2 text-[14.5px] text-slate-500">{ad.description}</p>}
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 text-[13.5px] font-semibold text-amber-700">
          {ad.link_url ? 'Купить' : 'Открыть'}
          <ExternalLink size={13} />
        </span>
      </div>
    </article>
  )
}

export function MyEntryRow({
  entry,
  onOpen,
  actions,
  stats,
  badge,
}: {
  entry: FeedEntry
  onOpen?: () => void
  actions: ReactNode
  stats?: ReactNode
  badge?: ReactNode
}) {
  const title = entry.item.title
  const cover = realPhotos(entry.item.photos)[0]
  const active = entry.item.is_active
  const vip = isPromoted(entry.item)
  const kindLabel =
    entry.kind === 'apartment' ? 'Квартира' : entry.kind === 'service' ? 'Услуга' : 'Акция'

  return (
    <div className={cn('card p-3', vip && 'ring-2 ring-vip/60')}>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onOpen}
          className="relative h-[70px] w-[70px] shrink-0 overflow-hidden rounded-xl bg-slate-100"
        >
          {cover ? (
            <SafeImage src={cover} alt={title} className="h-full w-full object-cover" />
          ) : (
            <span className="grid h-full w-full place-items-center bg-slate-50 text-slate-300">
              <Building2 size={20} />
            </span>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button type="button" onClick={onOpen} className="min-w-0 text-left">
              <h4 className="line-clamp-2 text-[15.5px] font-semibold leading-snug text-slate-900">{title}</h4>
            </button>
            <span
              className={cn(
                'chip shrink-0',
                active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
              )}
            >
              {active ? 'Активно' : 'Скрыто'}
            </span>
          </div>
          <p className="mt-1 flex items-center gap-1 text-[13.5px] text-slate-500">
            <span className="font-medium text-slate-600">{kindLabel}</span>
            <span className="text-slate-300">·</span>
            {entry.item.city}
            <span className="text-slate-300">·</span>
            {timeAgo(entry.item.created_at)}
          </p>
          {badge && <div className="mt-1.5">{badge}</div>}
          {vip && (
            <span className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-amber-600">
              <Sparkles size={11} />
              VIP до {entry.item.promoted_until ? formatDateShort(entry.item.promoted_until) : '-'}
            </span>
          )}
        </div>
      </div>
      {stats}
      <div className="mt-3 flex flex-wrap gap-2">{actions}</div>
    </div>
  )
}
