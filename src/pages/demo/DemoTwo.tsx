import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, Locate, Map as MapIcon, MapPin, Search, Star, X } from 'lucide-react'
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

const ACCENT = '#4F46E5'

function CoolCard({ entry, near }: { entry: FeedEntry; near: { lat: number; lng: number } | null }) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)
  const dist =
    near && hasCoords(entry.item)
      ? formatDistance(distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number }))
      : null

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl bg-[#FFFFFF] ring-1 ring-[#E1E7F3] transition hover:ring-[#C7D2FE] active:scale-[.995]">
      <div className="relative aspect-[16/10] shrink-0 overflow-hidden bg-[#E8EDF7]">
        <Link to={listingHref(card)}>
          {card.photo ? (
            <img
              src={card.photo}
              alt={card.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#E8EDF7] to-[#F7F9FD]" />
          )}
        </Link>

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {card.tag && (
              <span className="rounded-md bg-[#FFFFFF]/92 px-2 py-0.5 text-[10.5px] font-semibold text-[#312E81] shadow-sm">
                {card.tag}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label="В избранное"
            onClick={() => void toggle(card.kind, card.id)}
            className={cn(
              'grid h-9 w-9 place-items-center rounded-full shadow-sm backdrop-blur transition active:scale-90',
              saved ? 'bg-[#FFFFFF] text-[#F43F5E]' : 'bg-slate-900/25 text-white',
            )}
          >
            <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p className="text-[19px] font-extrabold leading-none tracking-tight text-[#1E1B4B]">{card.price}</p>
          {drop && (
            <span className="rounded-full bg-[#ECFDF5] px-1.5 py-0.5 text-[10.5px] font-bold text-[#047857]">
              −{drop.diff} BYN
            </span>
          )}
          {card.rating !== null && (
            <span className="ml-auto flex items-center gap-0.5 text-[12px] font-semibold text-[#334155]">
              <Star size={11} className="fill-amber-400 text-amber-400" />
              {card.rating.toFixed(1)}
            </span>
          )}
        </div>

        <h3 className="mt-1.5 line-clamp-2 text-[15px] font-semibold leading-snug text-[#0F172A]">{card.title}</h3>

        {card.meta.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {card.meta.map((value) => (
              <span
                key={value}
                className="rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[11.5px] font-medium text-[#4338CA]"
              >
                {value}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex items-center gap-1 pt-2.5 text-[12px] text-[#64748B]">
          <MapPin size={13} className="shrink-0 text-[#A5B4FC]" />
          <span className="truncate">{[card.district, card.city].filter(Boolean).join(', ')}</span>
          <span className="shrink-0 text-[#94A3B8]">· {card.created}</span>
          {dist && (
            <span className="shrink-0 font-semibold" style={{ color: ACCENT }}>
              · {dist}
            </span>
          )}
        </div>
      </div>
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
    <div className="min-h-screen bg-[#F2F5FA] text-[#0F172A]">
      <div className="sticky top-0 z-30 border-b border-[#E1E7F3] bg-[#FFFFFF]/95 backdrop-blur">
        <div className="mx-auto w-full max-w-4xl px-4 pb-2.5 pt-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="grid h-9 w-9 place-items-center rounded-xl text-[15px] font-black text-white"
                style={{ backgroundColor: ACCENT }}
              >
                A
              </span>
              <div className="leading-tight">
                <p className="text-[15px] font-extrabold tracking-tight">Avizo</p>
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#818CF8]">вариант 2 · прохладный</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#F2F5FA] px-3 py-1.5 text-[12px] font-semibold text-[#334155] ring-1 ring-[#E1E7F3]">
                {city}
              </span>
              <Link
                to="/profile/bookmarks"
                className="relative grid h-9 w-9 place-items-center rounded-full bg-[#F2F5FA] ring-1 ring-[#E1E7F3]"
              >
                <Heart size={16} className="text-[#334155]" />
                {count > 0 && (
                  <span
                    className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white"
                    style={{ backgroundColor: ACCENT }}
                  >
                    {count}
                  </span>
                )}
              </Link>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-[#F2F5FA] px-3 py-2.5 ring-1 ring-[#E1E7F3] focus-within:ring-[#A5B4FC]">
            <Search size={16} className="text-[#818CF8]" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Поиск по объявлениям"
              className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#94A3B8]"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Очистить">
                <X size={15} className="text-[#94A3B8]" />
              </button>
            )}
          </div>

          <div className="mt-2.5 flex gap-1 rounded-xl bg-[#E8EDF7] p-1">
            {DEMO_TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  'flex-1 rounded-lg px-2 py-1.5 text-[12px] font-semibold transition',
                  tab === item.key ? 'bg-[#FFFFFF] text-[#3730A3] shadow-sm' : 'text-[#64748B]',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-4xl px-4 pb-16">
        <div className="mt-4 flex items-center justify-between gap-2">
          <p className="text-[12.5px] text-[#64748B]">
            {loading
              ? 'Загружаем объявления…'
              : `${visible.length} ${plural(visible.length, 'объявление', 'объявления', 'объявлений')} · ${city}`}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as FeedFilters['sort'])}
              className="rounded-full bg-[#FFFFFF] px-2.5 py-1.5 text-[12px] font-semibold text-[#334155] outline-none ring-1 ring-[#E1E7F3]"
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
                'flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-semibold transition',
                nearby.filterRadius
                  ? 'text-white'
                  : nearby.near
                    ? 'bg-[#EEF2FF] text-[#4338CA] ring-1 ring-[#C7D2FE]'
                    : 'bg-[#FFFFFF] text-[#475569] ring-1 ring-[#E1E7F3]',
              )}
              style={nearby.filterRadius ? { backgroundColor: ACCENT } : undefined}
            >
              {nearby.filterRadius ? <X size={13} /> : <Locate size={13} />}
              {nearby.filterRadius ? nearby.label : nearby.busy ? 'Ищем…' : 'Рядом'}
            </button>
            <button
              type="button"
              onClick={() => setView(view === 'map' ? 'list' : 'map')}
              className={cn(
                'flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-semibold transition',
                view === 'map' ? 'text-white' : 'bg-[#FFFFFF] text-[#334155] ring-1 ring-[#E1E7F3]',
              )}
              style={view === 'map' ? { backgroundColor: ACCENT } : undefined}
            >
              <MapIcon size={13} />
              {view === 'map' ? 'Списком' : 'Карта'}
            </button>
          </div>
        </div>

        {nearby.filterRadius && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto">
            {[500, 1000, 3000, 5000].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => nearby.setRadius(value)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold',
                  nearby.radius === value
                    ? 'text-white'
                    : 'bg-[#FFFFFF] text-[#4338CA] ring-1 ring-[#E1E7F3]',
                )}
                style={nearby.radius === value ? { backgroundColor: ACCENT } : undefined}
              >
                {value < 1000 ? `${value} м` : `${value / 1000} км`}
              </button>
            ))}
            <button type="button" onClick={nearby.clear} className="shrink-0 px-2 text-[12px] text-[#64748B]">
              Сбросить
            </button>
          </div>
        )}

        {nearby.error && <p className="mt-2 text-[12px] text-[#E11D48]">{nearby.error}</p>}
        {error && <p className="mt-2 text-[12px] text-[#E11D48]">Не удалось загрузить: {error}</p>}

        {view === 'map' ? (
          <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-[#E1E7F3]">
            <Suspense fallback={<div className="h-[380px] animate-pulse bg-[#E8EDF7]" />}>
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
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[310px] animate-pulse rounded-2xl bg-[#E8EDF7]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            {visible.map((entry) => (
              <CoolCard key={`${entry.kind}-${entry.item.id}`} entry={entry} near={nearby.near} />
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B]">
          <span>Демо-дизайн 2. Данные и функции настоящие.</span>
          <div className="flex items-center gap-2">
            <Link
              to="/demo-3"
              className="rounded-full px-3 py-1.5 font-semibold text-white"
              style={{ backgroundColor: ACCENT }}
            >
              Вариант 3 →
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
