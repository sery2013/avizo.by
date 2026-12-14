import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Locate, Map as MapIcon, MapPin, Search, SlidersHorizontal, Star, X } from 'lucide-react'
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

const PALETTE = {
  bg: 'bg-[#F6F2EA]',
  ink: 'text-[#16241F]',
  muted: 'text-[#6F7F78]',
  accent: 'text-[#0E7C66]',
  accentBg: 'bg-[#0E7C66]',
  accentSoft: 'bg-[#0E7C66]/10',
  card: 'bg-[#FFFFFF]',
}

function DemoOneCard({ entry, near }: { entry: FeedEntry; near: { lat: number; lng: number } | null }) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)
  const dist =
    near && hasCoords(entry.item)
      ? formatDistance(distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number }))
      : null

  return (
    <article className="group">
      <div className="relative overflow-hidden rounded-[26px] bg-[#E7E1D6]">
        <Link to={listingHref(card)}>
          {card.photo ? (
            <img
              src={card.photo}
              alt={card.title}
              loading="lazy"
              className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="aspect-[4/3] w-full bg-gradient-to-br from-[#DCE7DE] to-[#F1E9DA]" />
          )}
        </Link>
        <button
          type="button"
          aria-label="В избранное"
          onClick={() => void toggle(card.kind, card.id)}
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-[#FFFFFF]/85 backdrop-blur transition active:scale-95"
        >
          <Heart size={16} className={saved ? 'fill-[#0E7C66] text-[#0E7C66]' : 'text-[#16241F]'} />
        </button>
        {card.tag && (
          <span className="absolute left-3 top-3 rounded-full bg-[#FFFFFF]/90 px-2.5 py-1 text-[10.5px] font-semibold tracking-wide text-[#16241F] backdrop-blur">
            {card.tag}
          </span>
        )}
        {drop && (
          <span className="absolute bottom-3 left-3 rounded-full bg-[#0E7C66] px-2.5 py-1 text-[11px] font-semibold text-white">
            −{drop.diff} BYN
          </span>
        )}
      </div>

      <div className="mt-3 px-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[17px] font-semibold tracking-tight text-[#16241F]">{card.price}</p>
          {card.rating !== null && (
            <span className="flex items-center gap-1 text-[12px] font-semibold text-[#16241F]">
              <Star size={12} className="fill-[#E8B23A] text-[#E8B23A]" />
              {card.rating.toFixed(1)}
            </span>
          )}
        </div>
        <Link to={listingHref(card)} className="mt-1 block text-[14px] leading-snug text-[#16241F]/90">
          {card.title}
        </Link>
        <p className="mt-1 text-[12px] text-[#6F7F78]">
          {[...card.meta, [card.district, card.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
        </p>
        <p className="mt-1 flex items-center gap-1 text-[11.5px] text-[#8A968F]">
          <MapPin size={11} />
          {card.created}
          {dist && <span className="font-medium text-[#0E7C66]">· {dist}</span>}
        </p>
      </div>
    </article>
  )
}

export function DemoOne() {
  useDemoSurface(1)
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
    <div className={cn('min-h-screen', PALETTE.bg, PALETTE.ink)}>
      <div className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0E7C66] text-[15px] font-bold text-white">
              A
            </span>
            <div className="leading-none">
              <p className="text-[15px] font-bold tracking-tight">Avizo</p>
              <p className="mt-1 text-[10.5px] uppercase tracking-[0.18em] text-[#8A968F]">вариант 1 · светлый</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-medium text-[#16241F] ring-1 ring-[#E4DED2]">
              {city}
            </span>
            <Link
              to="/profile/bookmarks"
              className="relative grid h-9 w-9 place-items-center rounded-full bg-[#FFFFFF] ring-1 ring-[#E4DED2]"
            >
              <Heart size={15} />
              {count > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#0E7C66] px-1 text-[10px] font-bold text-white">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>

        <h1 className="mt-8 font-serif text-[34px] leading-[1.05] tracking-tight sm:text-[44px]">
          Жильё и мастера
          <br />
          <span className="text-[#0E7C66]">рядом с вами</span>
        </h1>

        <div className="mt-6 flex items-center gap-2 rounded-full bg-[#FFFFFF] px-4 py-3 shadow-[0_18px_40px_-28px_rgba(22,36,31,.55)] ring-1 ring-[#EDE7DC]">
          <Search size={17} className="text-[#8A968F]" />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Город, район или услуга"
            className="w-full bg-transparent text-[14px] outline-none placeholder:text-[#A6AFA9]"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Очистить">
              <X size={15} className="text-[#8A968F]" />
            </button>
          )}
        </div>

        <div className="no-scrollbar mt-5 flex gap-5 overflow-x-auto text-[13.5px] font-medium">
          {DEMO_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'whitespace-nowrap pb-1.5 transition',
                tab === item.key
                  ? 'border-b-2 border-[#0E7C66] text-[#16241F]'
                  : 'border-b-2 border-transparent text-[#8A968F]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-full bg-[#FFFFFF] px-3 py-2 text-[12px] font-medium ring-1 ring-[#E4DED2]">
            <SlidersHorizontal size={13} className="text-[#8A968F]" />
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as FeedFilters['sort'])}
              className="bg-transparent outline-none"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              if (!nearby.near) nearby.locate({ filter: true })
              else if (!nearby.filterRadius) nearby.setFilterRadius(true)
              else nearby.clear()
            }}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-2 text-[12px] font-semibold transition',
              nearby.filterRadius ? 'bg-[#0E7C66] text-white' : 'bg-[#FFFFFF] text-[#16241F] ring-1 ring-[#E4DED2]',
            )}
          >
            {nearby.filterRadius ? <X size={13} /> : <Locate size={13} />}
            {nearby.filterRadius ? nearby.label : nearby.busy ? 'Ищем…' : 'Рядом'}
          </button>
          <button
            type="button"
            onClick={() => setView(view === 'map' ? 'list' : 'map')}
            className="flex items-center gap-1.5 rounded-full bg-[#FFFFFF] px-3 py-2 text-[12px] font-medium ring-1 ring-[#E4DED2]"
          >
            {view === 'map' ? <Search size={13} /> : <MapIcon size={13} />}
            {view === 'map' ? 'Списком' : 'Карта'}
          </button>
          <span className="ml-auto text-[12px] text-[#8A968F]">
            {visible.length} {plural(visible.length, 'вариант', 'варианта', 'вариантов')}
          </span>
        </div>

        {nearby.filterRadius && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto">
            {[500, 1000, 3000, 5000].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => nearby.setRadius(value)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold',
                  nearby.radius === value ? 'bg-[#16241F] text-white' : 'bg-[#FFFFFF] text-[#6F7F78] ring-1 ring-[#E4DED2]',
                )}
              >
                {value < 1000 ? `${value} м` : `${value / 1000} км`}
              </button>
            ))}
            <button type="button" onClick={nearby.clear} className="shrink-0 px-2 text-[11.5px] text-[#8A968F]">
              Сбросить
            </button>
          </div>
        )}

        {nearby.error && <p className="mt-2 text-[12px] text-[#B4462F]">{nearby.error}</p>}
        {error && <p className="mt-2 text-[12px] text-[#B4462F]">Не удалось загрузить: {error}</p>}

        {view === 'map' ? (
          <div className="mt-5 overflow-hidden rounded-[26px] ring-1 ring-[#E4DED2]">
            <Suspense fallback={<div className="h-[380px] animate-pulse bg-[#E7E1D6]" />}>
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
          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[4/3] rounded-[26px] bg-[#E7E1D6]" />
                <div className="mt-3 h-3 w-24 rounded bg-[#E7E1D6]" />
                <div className="mt-2 h-3 w-40 rounded bg-[#EDE7DC]" />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((entry) => (
              <DemoOneCard key={`${entry.kind}-${entry.item.id}`} entry={entry} near={nearby.near} />
            ))}
          </div>
        )}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-[#FFFFFF] px-4 py-3 text-[12px] ring-1 ring-[#EDE7DC]">
          <p className="text-[#6F7F78]">Демо-дизайн 1. Данные и функции настоящие.</p>
          <div className="flex items-center gap-2">
            <Link to="/demo-2" className="rounded-full bg-[#16241F] px-3 py-1.5 font-semibold text-white">
              Вариант 2 →
            </Link>
            <Link to="/apartments" className="text-[#8A968F] underline">
              Обычная версия
            </Link>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
        <div className="flex items-center gap-1 rounded-full bg-[#16241F]/95 px-2 py-2 text-[11px] font-medium text-white shadow-xl backdrop-blur">
          {['Главная', 'Поиск', 'Избранное', 'Профиль'].map((label, index) => (
            <span
              key={label}
              className={cn('rounded-full px-3 py-1.5', index === 0 ? 'bg-[#FFFFFF]/15' : 'text-white/60')}
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
