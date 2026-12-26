import { Link } from 'react-router-dom'
import { ArrowRight, Clock3, Heart, Image as ImageIcon, Star, TrainFront } from 'lucide-react'
import type { FeedEntry } from '../lib/types'
import { useSellerName, useSellerSlug } from '../lib/sellers'
import { categoryLabel } from '../lib/constants'
import { useBookmarks } from '../hooks/useBookmarks'
import {
  checkedRecently,
  freshnessHint,
  cn,
  formatNumber,
  formatPrice,
  isPromoted,
  realPhotos,
  timeAgo,
  unitLabel,
} from '../lib/utils'
import { usePriceDrop } from '../lib/priceHistory'
import { distanceKm, formatDistance, hasCoords, type LatLng } from '../lib/geo'
import { SafeImage } from './SafeImage'

interface RowProps {
  entry: FeedEntry
  onOpen: (entry: FeedEntry) => void
  near?: LatLng | null
  index?: number
}

function RowPhoto({ entry, onOpen }: { entry: FeedEntry; onOpen: (entry: FeedEntry) => void }) {
  const item = entry.item
  const photos = realPhotos(item.photos)
  return (
    <button
      type="button"
      onClick={() => onOpen(entry)}
      aria-label={item.title}
      className="relative block h-[82px] w-[96px] shrink-0 overflow-hidden rounded-[14px] bg-slate-100 sm:h-[96px] sm:w-[132px]"
    >
      {photos[0] ? (
        <SafeImage
          src={photos[0]}
          alt={item.title}
          className="h-full w-full object-cover"
          fallback={<span className="block h-full w-full bg-gradient-to-br from-slate-100 to-brand-50" />}
        />
      ) : (
        <span className="block h-full w-full bg-gradient-to-br from-slate-100 to-brand-50" />
      )}
      {photos.length > 1 && (
        <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded-full bg-slate-950/70 px-1.5 py-0.5 text-[12px] font-bold text-white">
          <ImageIcon size={10} />
          {photos.length}
        </span>
      )}
    </button>
  )
}

function Chips({ values }: { values: (string | null | undefined)[] }) {
  const list = values.filter((value): value is string => Boolean(value))
  if (list.length === 0) return null
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {list.map((value) => (
        <span
          key={value}
          className="rounded-full bg-slate-100 px-2 py-1 text-[13px] font-semibold text-slate-600"
        >
          {value}
        </span>
      ))}
    </div>
  )
}

export function EntryRow({ entry, onOpen, near, index }: RowProps) {
  const item = entry.item
  const type = entry.kind
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(type, item.id)
  const drop = usePriceDrop(entry.kind === 'deal' ? null : entry.kind, item.id)
  const vip = isPromoted(item)
  // Снятое с публикации объявление может остаться в «Избранном», но свежая
  // проверка источника не делает его актуальным.
  const checked = item.is_active !== false && checkedRecently(item.checked_at)
  const dist =
    near && hasCoords(item)
      ? formatDistance(distanceKm(near, { lat: item.lat as number, lng: item.lng as number }))
      : null

  const apt = entry.kind === 'apartment' ? entry.item : null
  const svc = entry.kind === 'service' ? entry.item : null
  const deal = entry.kind === 'deal' ? entry.item : null

  const section = apt ? (apt.property_type === 'house' ? 'Дома' : 'Квартиры') : null
  const serviceLabel = svc
    ? svc.is_job
      ? 'Вакансии'
      : categoryLabel(svc.section === 'repair' ? 'masters' : 'services', svc.category)
    : null

  const chips: (string | null)[] = []
  let price = ''
  let priceNote = ''

  if (apt) {
    const rooms =
      apt.rooms === null || apt.rooms === undefined
        ? null
        : apt.rooms === 0
          ? 'Студия'
          : `${apt.rooms} ${apt.rooms === 1 ? 'комната' : apt.rooms < 5 ? 'комнаты' : 'комнат'}`
    chips.push(rooms, apt.area ? `${formatNumber(apt.area)} м²` : null)
    chips.push(apt.floor && apt.total_floors ? `${apt.floor}/${apt.total_floors}` : null)
    chips.push(apt.district)
    price = formatPrice(apt.price, unitLabel(apt.price_unit))
  } else if (svc) {
    chips.push(
      svc.experience_years ? `опыт ${svc.experience_years} лет` : null,
      svc.rating && svc.reviews_count ? `${Number(svc.rating).toFixed(1)} · ${svc.reviews_count} отз.` : null,
    )
    price = svc.price_from !== null ? `от ${formatPrice(svc.price_from, unitLabel(svc.price_unit))}` : 'Договорная'
  } else if (deal) {
    const percent = deal.title.match(/(\d+)\s*%/)
    price = percent ? `−${percent[1]}%` : 'Акция'
  }

  const sellerName = useSellerName(item.owner_id)
  const sellerSlug = useSellerSlug(item.owner_id)
  const author =
    (deal ? deal.place_name || sellerName : svc?.contact_name || apt?.contact_name || sellerName) ||
    (deal ? 'Акция города' : 'Автор')

  return (
    <article
      onClick={() => onOpen(entry)}
      className={cn(
        'card group grid cursor-pointer grid-cols-[96px_minmax(0,1fr)] items-start gap-3 p-3 transition active:scale-[.997] sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-3.5 lg:grid-cols-[26px_132px_minmax(0,1fr)_auto] lg:items-center lg:gap-4',
        vip && 'ring-1 ring-brand-200/70',
      )}
    >
      {typeof index === 'number' && (
        <span className="hidden text-center text-[14px] font-bold text-slate-300 lg:block">
          {String(index + 1).padStart(2, '0')}
        </span>
      )}

      <RowPhoto entry={entry} onOpen={onOpen} />

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          <span>{section ?? serviceLabel ?? 'Акции'}</span>
          <span className="text-slate-300">·</span>
          <span>{item.city}</span>
          {vip && (
            <span className="vip-badge rounded-full px-1.5 py-0.5 text-[12px] font-bold tracking-[0.06em]">
              VIP
            </span>
          )}
          {apt?.is_owner && (
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[12.5px] font-semibold normal-case tracking-normal text-emerald-700">
              Собственник
            </span>
          )}
          {checked && (
            <span
              title={freshnessHint(item.checked_at)}
              className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[12.5px] font-semibold normal-case tracking-normal text-brand-700"
            >
              Актуально
            </span>
          )}
        </div>

        <h3 className="mt-1.5 line-clamp-2 text-[16px] font-bold leading-snug tracking-tight text-slate-900 lg:text-[18px]">
          {item.title}
        </h3>

        <Chips values={chips} />

        {apt?.metro_station && apt.metro_minutes ? (
          <p className="mt-1.5 flex items-center gap-1 text-[13px] font-semibold text-emerald-700">
            <TrainFront size={12} />
            {apt.metro_minutes} мин до метро {apt.metro_station}
          </p>
        ) : null}

        <div className="mt-2 flex items-center gap-1.5 text-[13.5px] font-medium text-slate-500">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-600 to-violet-600 text-[12px] font-bold text-white">
            {author.trim().charAt(0).toUpperCase()}
          </span>
          <Link
            to={`/seller/${sellerSlug || item.owner_id}/`}
            onClick={(event) => event.stopPropagation()}
            title="Профиль автора"
            className="truncate rounded transition hover:text-brand-600 hover:underline"
          >
            {author}
          </Link>
          {checked && <Clock3 size={13} className="shrink-0 text-slate-400" aria-label={freshnessHint(item.checked_at)} />}
          {svc && svc.reviews_count > 0 && (
            <span className="ml-1 flex shrink-0 items-center gap-0.5 text-amber-600">
              <Star size={11} fill="currentColor" strokeWidth={0} />
              {Number(svc?.rating ?? 0).toFixed(1)}
            </span>
          )}
        </div>
      </div>

      <div className="col-span-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 lg:col-span-1 lg:flex-col lg:items-end lg:gap-1.5 lg:border-0 lg:pt-0">
        <div className="min-w-0">
          <span className="block text-[20px] font-bold leading-none tracking-tight text-slate-900 lg:text-[23px]">
            {price}
          </span>
          {drop && (
            <span className="mt-1 flex items-center gap-1.5">
              <span className="text-[13px] font-semibold text-slate-400 line-through">
                {formatNumber(drop.from)}
              </span>
              <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[12px] font-bold leading-none text-white">
                цена −{drop.percent}%
              </span>
            </span>
          )}
          {priceNote && <span className="mt-0.5 block truncate text-[13px] text-slate-400">{priceNote}</span>}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label={saved ? 'Убрать из избранного' : 'В избранное'}
            onClick={(event) => {
              event.stopPropagation()
              void toggle(type, item.id)
            }}
            className={cn(
              'grid h-8 w-8 place-items-center rounded-full ring-1 transition active:scale-90',
              saved ? 'bg-rose-50 text-rose-500 ring-rose-100' : 'bg-white text-slate-500 ring-slate-200',
            )}
          >
            <Heart size={15} fill={saved ? 'currentColor' : 'none'} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            aria-label="Открыть объявление"
            onClick={(event) => {
              event.stopPropagation()
              onOpen(entry)
            }}
            className="grid h-9 w-9 place-items-center rounded-full bg-brand-600 text-white shadow-sm transition hover:bg-brand-700 active:scale-90"
          >
            <ArrowRight size={16} strokeWidth={2.4} />
          </button>
        </div>

        <span className="shrink-0 text-[13px] text-slate-400 lg:mt-0.5">
          {dist ? dist : timeAgo(item.created_at)}
        </span>
      </div>
    </article>
  )
}
