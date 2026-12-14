import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Locate, MapPin, Search, Star, X } from 'lucide-react'
import { useBookmarks } from '../../hooks/useBookmarks'
import { useNearby } from '../../hooks/useNearby'
import { SORT_OPTIONS } from '../../lib/constants'
import { distanceKm, formatDistance, hasCoords } from '../../lib/geo'
import { sortEntries } from '../../lib/queries'
import { usePriceDrop } from '../../lib/priceHistory'
import { cn, plural } from '../../lib/utils'
import type { FeedEntry, FeedFilters } from '../../lib/types'
import { DEMO_TABS, cardInfo, listingHref, useDemoFeed, useDemoSurface, type DemoTab } from './shared'

const ListingsMap = lazy(() => import('../../components/ListingsMap'))

function DemoThreeCard({
  entry,
  near,
  wide,
}: {
  entry: FeedEntry
  near: { lat: number; lng: number } | null
  wide: boolean
}) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)
  const dist =
    near && hasCoords(entry.item)
      ? formatDistance(distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number }))
      : null

  return (
    <article
      className={cn(
        'group border-2 border-[#0A0A0A] bg-[#FFFFFF] shadow-[6px_6px_0_#0A0A0A] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#0A0A0A]',
        wide && 'sm:col-span-2',
      )}
    >
      <div className={cn('relative overflow-hidden border-b-2 border-[#0A0A0A] bg-[#EDE9E1]', wide ? 'aspect-[16/10] sm:aspect-[21/9]' : 'aspect-[5/4]')}>
        <Link to={listingHref(card)}>
          {card.photo ? (
            <img
              src={card.photo}
              alt={card.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="h-full w-full bg-[#EDE9E1]" />
          )}
        </Link>
        {card.tag && (
          <span className="absolute left-0 top-0 border-b-2 border-r-2 border-[#0A0A0A] bg-[#FF4D00] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-white">
            {card.tag}
          </span>
        )}
        <button
          type="button"
          aria-label="В избранное"
          onClick={() => void toggle(card.kind, card.id)}
          className="absolute right-2 top-2 grid h-9 w-9 place-items-center border-2 border-[#0A0A0A] bg-[#FFFFFF]"
        >
          <Heart size={15} className={saved ? 'fill-[#FF4D00] text-[#FF4D00]' : 'text-[#0A0A0A]'} />
        </button>
        {drop && (
          <span className="absolute bottom-0 right-0 border-l-2 border-t-2 border-[#0A0A0A] bg-[#0A0A0A] px-2 py-1 text-[10.5px] font-bold uppercase text-[#FF4D00]">
            −{drop.diff} BYN
          </span>
        )}
      </div>

      <div className="p-3.5">
        <div className="flex items-end justify-between gap-2">
          <p className="text-[21px] font-black leading-none tracking-tight text-[#0A0A0A]">{card.price}</p>
          {card.rating !== null && (
            <span className="flex items-center gap-1 border-2 border-[#0A0A0A] px-1.5 py-0.5 text-[11px] font-bold">
              <Star size={10} className="fill-[#FF4D00] text-[#FF4D00]" />
              {card.rating.toFixed(1)}
            </span>
          )}
        </div>
        <Link
          to={listingHref(card)}
          className="mt-2 block line-clamp-2 text-[13.5px] font-semibold uppercase leading-snug tracking-tight text-[#0A0A0A]"
        >
          {card.title}
        </Link>
        <p className="mt-1.5 text-[11.5px] font-medium text-[#5A5A5A]">
          {[card.meta.join(' / '), [card.district, card.city].filter(Boolean).join(', ')].filter(Boolean).join(' — ')}
        </p>
        <div className="mt-2 flex items-center justify-between border-t-2 border-dashed border-[#0A0A0A]/20 pt-2 text-[11px] font-semibold uppercase tracking-wide text-[#5A5A5A]">
          <span className="flex items-center gap-1">
            <MapPin size={11} />
            {card.created}
          </span>
          {dist && <span className="bg-[#FF4D00] px-1.5 py-0.5 text-white">{dist}</span>}
        </div>
      </div>
    </article>
  )
}

export function DemoThree() {
  useDemoSurface(3)
  const [tab, setTab] = useState<DemoTab>('apartments')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<FeedFilters['sort']>('new')
  const [view, setView] = useState<'list' | 'map'>('list')
  const nearby = useNearby()
  const { items, loading, error, city } = useDemoFeed(tab, q)
  const { count } = useBookmarks()

  const visible = useMemo(() => {
    const base =
      nearby.near && nearby.filterRadius
        ? items.filter(
            (entry) =>
              hasCoords(entry.item) &&
              distanceKm(nearby.near as { lat: number; lng: number }, {
                lat: entry.item.lat as number,
                lng: entry.item.lng as number,
              }) <=
                nearby.radius / 1000,
          )
        : items
    return sortEntries(base, sort, nearby.near)
  }, [items, sort, nearby.near, nearby.filterRadius, nearby.radius])

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0A0A0A]">
      <div className="border-b-2 border-[#0A0A0A] bg-[#0A0A0A] text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center bg-[#FF4D00] text-[15px] font-black text-white">A</span>
            <span className="text-[14px] font-black uppercase tracking-[0.16em]">Avizo</span>
            <span className="hidden text-[10px] uppercase tracking-[0.2em] text-white/50 sm:inline">вариант 3 · контраст</span>
          </div>
          <div className="flex items-center gap-2 text-[11.5px]">
            <span className="border border-white/25 px-2 py-1 uppercase tracking-wide">{city}</span>
            <Link to="/profile/bookmarks" className="relative grid h-8 w-8 place-items-center border border-white/25">
              <Heart size={14} />
              {count > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center bg-[#FF4D00] px-1 text-[10px] font-black text-white">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6">
        <div className="flex items-end justify-between gap-4">
          <h1 className="text-[38px] font-black uppercase leading-[0.9] tracking-[-0.02em] sm:text-[56px]">
            Снять
            <br />
            рядом
          </h1>
          <p className="text-right text-[44px] font-black leading-none text-[#FF4D00] sm:text-[64px]">
            {visible.length}
            <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-[#0A0A0A]">
              {plural(visible.length, 'вариант', 'варианта', 'вариантов')}
            </span>
          </p>
        </div>

        <div className="mt-5 flex border-2 border-[#0A0A0A]">
          <div className="flex flex-1 items-center gap-2 px-3">
            <Search size={16} />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Поиск"
              className="w-full bg-transparent py-3 text-[13.5px] font-medium outline-none placeholder:text-[#8A8A8A]"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Очистить">
                <X size={15} />
              </button>
            )}
          </div>
          <span className="grid w-12 place-items-center border-l-2 border-[#0A0A0A] bg-[#FF4D00] text-white">
            <Search size={16} />
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {DEMO_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'border-2 border-[#0A0A0A] px-3 py-1.5 text-[11.5px] font-black uppercase tracking-wide transition',
                tab === item.key ? 'bg-[#0A0A0A] text-white' : 'bg-[#FFFFFF] text-[#0A0A0A]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as FeedFilters['sort'])}
            className="border-2 border-[#0A0A0A] bg-[#FFFFFF] px-2.5 py-2 text-[11.5px] font-bold uppercase tracking-wide outline-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!nearby.near) nearby.locate({ filter: true })
              else if (!nearby.filterRadius) nearby.setFilterRadius(true)
              else nearby.clear()
            }}
            className={cn(
              'flex items-center gap-1.5 border-2 border-[#0A0A0A] px-3 py-2 text-[11.5px] font-black uppercase tracking-wide',
              nearby.filterRadius ? 'bg-[#FF4D00] text-white' : 'bg-[#FFFFFF] text-[#0A0A0A]',
            )}
          >
            {nearby.filterRadius ? <X size={13} /> : <Locate size={13} />}
            {nearby.filterRadius ? nearby.label : nearby.busy ? 'Ищем…' : 'Рядом'}
          </button>
          <button
            type="button"
            onClick={() => setView(view === 'map' ? 'list' : 'map')}
            className="flex items-center gap-1.5 border-2 border-[#0A0A0A] px-3 py-2 text-[11.5px] font-black uppercase tracking-wide"
          >
            {view === 'map' ? 'Списком' : 'Карта'}
          </button>
        </div>

        {nearby.filterRadius && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto">
            {[500, 1000, 3000, 5000].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => nearby.setRadius(value)}
                className={cn(
                  'shrink-0 border-2 border-[#0A0A0A] px-2.5 py-1 text-[11px] font-bold',
                  nearby.radius === value ? 'bg-[#0A0A0A] text-white' : 'bg-[#FFFFFF]',
                )}
              >
                {value < 1000 ? `${value} м` : `${value / 1000} км`}
              </button>
            ))}
            <button type="button" onClick={nearby.clear} className="shrink-0 px-2 text-[11px] font-semibold underline">
              Сбросить
            </button>
          </div>
        )}

        {nearby.error && <p className="mt-2 text-[12px] font-semibold text-[#C42B00]">{nearby.error}</p>}
        {error && <p className="mt-2 text-[12px] font-semibold text-[#C42B00]">Не удалось загрузить: {error}</p>}

        {view === 'map' ? (
          <div className="mt-4 border-2 border-[#0A0A0A]">
            <Suspense fallback={<div className="h-[380px] animate-pulse bg-[#EDE9E1]" />}>
              <ListingsMap
                entries={visible}
                city={city}
                near={nearby.near}
                radius={nearby.filterRadius ? nearby.radius : 0}
                radiusLabel={nearby.label}
                onOpen={(entry) => {
                  window.location.href = `/listing/${entry.kind}/${entry.item.id}`
                }}
              />
            </Suspense>
          </div>
        ) : loading ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[300px] animate-pulse border-2 border-[#0A0A0A] bg-[#EDE9E1]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {visible.map((entry, index) => (
              <DemoThreeCard
                key={`${entry.kind}-${entry.item.id}`}
                entry={entry}
                near={nearby.near}
                wide={index === 0}
              />
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#0A0A0A] pt-3 text-[11px] font-semibold uppercase tracking-wide">
          <span className="text-[#5A5A5A]">Демо-дизайн 3. Данные и функции настоящие.</span>
          <div className="flex items-center gap-3">
            <Link to="/demo-1" className="bg-[#FF4D00] px-3 py-1.5 text-white">
              ← Вариант 1
            </Link>
            <Link to="/apartments" className="underline">
              Обычная версия
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
