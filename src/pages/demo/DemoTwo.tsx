import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Locate, MapPin, Search, Star, X, Zap } from 'lucide-react'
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

function DemoTwoRow({ entry, near }: { entry: FeedEntry; near: { lat: number; lng: number } | null }) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)
  const dist =
    near && hasCoords(entry.item)
      ? formatDistance(distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number }))
      : null

  return (
    <article className="relative flex gap-3 rounded-[22px] bg-[#101620] p-2.5 ring-1 ring-white/[0.06] transition hover:ring-[#C9F75A]/40">
      <Link to={listingHref(card)} className="relative shrink-0 overflow-hidden rounded-2xl">
        {card.photo ? (
          <img src={card.photo} alt={card.title} loading="lazy" className="h-[104px] w-[104px] object-cover" />
        ) : (
          <div className="h-[104px] w-[104px] bg-gradient-to-br from-[#1B2433] to-[#0E131B]" />
        )}
        {drop && (
          <span className="absolute bottom-1.5 left-1.5 rounded-md bg-[#C9F75A] px-1.5 py-0.5 text-[10px] font-bold text-[#0A0F14]">
            −{drop.diff}
          </span>
        )}
      </Link>

      <div className="min-w-0 flex-1 pr-8">
        <div className="flex items-baseline gap-2">
          <p className="text-[16.5px] font-bold tracking-tight text-[#C9F75A]">{card.price}</p>
          {card.rating !== null && (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-[#E8EEF7]">
              <Star size={10} className="fill-[#C9F75A] text-[#C9F75A]" />
              {card.rating.toFixed(1)}
            </span>
          )}
        </div>
        <Link to={listingHref(card)} className="mt-1 block line-clamp-2 text-[13.5px] font-medium leading-snug text-[#E8EEF7]">
          {card.title}
        </Link>
        <p className="mt-1 truncate text-[11.5px] text-[#8592A5]">
          {[card.tag, ...card.meta].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#6F7C8F]">
          <span className="flex items-center gap-1">
            <MapPin size={10} />
            {card.city}
          </span>
          <span>{card.created}</span>
          {dist && (
            <span className="rounded-full bg-[#8B5CF6]/15 px-2 py-0.5 font-semibold text-[#B69CFF]">{dist}</span>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-label="В избранное"
        onClick={() => void toggle(card.kind, card.id)}
        className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-white/[0.06]"
      >
        <Heart size={14} className={saved ? 'fill-[#C9F75A] text-[#C9F75A]' : 'text-[#8592A5]'} />
      </button>
    </article>
  )
}

export function DemoTwo() {
  useDemoSurface(2)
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
    <div className="min-h-screen bg-[#070A0F] text-[#E8EEF7]">
      <div className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#C9F75A] text-[15px] font-black text-[#070A0F]">
              A
            </span>
            <div>
              <p className="text-[15px] font-bold tracking-tight">Avizo</p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#6F7C8F]">вариант 2 · неон</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#101620] px-3 py-1.5 text-[11.5px] text-[#B6C2D2] ring-1 ring-white/10">
              {city}
            </span>
            <Link
              to="/profile/bookmarks"
              className="relative grid h-9 w-9 place-items-center rounded-full bg-[#101620] ring-1 ring-white/10"
            >
              <Heart size={15} />
              {count > 0 && (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#C9F75A] px-1 text-[10px] font-bold text-[#070A0F]">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>

        <div className="mt-6">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#6F7C8F]">Найдено рядом</p>
          <h1 className="mt-1 text-[27px] font-black leading-tight tracking-tight">
            {visible.length} {plural(visible.length, 'вариант', 'варианта', 'вариантов')}
            <span className="text-[#C9F75A]">.</span>
          </h1>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#101620] px-3.5 py-3 ring-1 ring-white/10 focus-within:ring-[#C9F75A]/50">
          <Search size={16} className="text-[#6F7C8F]" />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Что ищем?"
            className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#5C697B]"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Очистить">
              <X size={14} className="text-[#6F7C8F]" />
            </button>
          )}
        </div>

        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto rounded-2xl bg-[#0C1118] p-1 ring-1 ring-white/[0.06]">
          {DEMO_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'shrink-0 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition',
                tab === item.key ? 'bg-[#1A2230] text-[#C9F75A]' : 'text-[#6F7C8F]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as FeedFilters['sort'])}
            className="rounded-xl bg-[#101620] px-3 py-2 text-[12px] font-medium text-[#B6C2D2] outline-none ring-1 ring-white/10"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value} className="bg-[#101620]">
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
              'flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-semibold transition',
              nearby.filterRadius
                ? 'bg-[#C9F75A] text-[#070A0F]'
                : 'bg-[#101620] text-[#B6C2D2] ring-1 ring-white/10',
            )}
          >
            {nearby.filterRadius ? <X size={13} /> : <Locate size={13} />}
            {nearby.filterRadius ? nearby.label : nearby.busy ? 'Ищем…' : 'Рядом'}
          </button>
          <button
            type="button"
            onClick={() => setView(view === 'map' ? 'list' : 'map')}
            className="ml-auto flex items-center gap-1.5 rounded-xl bg-[#101620] px-3 py-2 text-[12px] font-medium text-[#B6C2D2] ring-1 ring-white/10"
          >
            <Zap size={13} className="text-[#C9F75A]" />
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
                  'shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-semibold',
                  nearby.radius === value
                    ? 'bg-[#C9F75A] text-[#070A0F]'
                    : 'bg-[#101620] text-[#8592A5] ring-1 ring-white/10',
                )}
              >
                {value < 1000 ? `${value} м` : `${value / 1000} км`}
              </button>
            ))}
            <button type="button" onClick={nearby.clear} className="shrink-0 px-2 text-[11.5px] text-[#6F7C8F]">
              Сбросить
            </button>
          </div>
        )}

        {nearby.error && <p className="mt-2 text-[12px] text-[#FF8A7A]">{nearby.error}</p>}
        {error && <p className="mt-2 text-[12px] text-[#FF8A7A]">Не удалось загрузить: {error}</p>}

        {view === 'map' ? (
          <div className="mt-4 overflow-hidden rounded-[22px] ring-1 ring-white/10">
            <Suspense fallback={<div className="h-[380px] animate-pulse bg-[#101620]" />}>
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
          <div className="mt-4 space-y-2.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[124px] animate-pulse rounded-[22px] bg-[#101620]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {visible.map((entry) => (
              <DemoTwoRow key={`${entry.kind}-${entry.item.id}`} entry={entry} near={nearby.near} />
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6F7C8F]">
          <span>Демо-дизайн 2. Данные и функции настоящие.</span>
          <div className="flex items-center gap-2">
            <Link to="/demo-3" className="rounded-full bg-[#C9F75A] px-3 py-1.5 font-semibold text-[#070A0F]">
              Вариант 3 →
            </Link>
            <Link to="/apartments" className="underline">
              Обычная версия
            </Link>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#070A0F]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between text-[11.5px] font-medium">
          <span className="text-[#8592A5]">
            {visible.length} {plural(visible.length, 'объявление', 'объявления', 'объявлений')}
          </span>
          <button
            type="button"
            onClick={() => setView(view === 'map' ? 'list' : 'map')}
            className="rounded-full bg-[#1A2230] px-4 py-2 text-[#C9F75A]"
          >
            {view === 'map' ? 'Показать списком' : 'Показать на карте'}
          </button>
        </div>
      </div>
    </div>
  )
}
