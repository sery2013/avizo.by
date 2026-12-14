import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BedDouble, Heart, Locate, Map as MapIcon, MapPin, Ruler, Search, Star, X } from 'lucide-react'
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

const ACCENT = '#C2410C'
const ROOM_CHIPS: { value: number | null; label: string }[] = [
  { value: null, label: 'Все' },
  { value: 0, label: 'Студии' },
  { value: 1, label: '1 комната' },
  { value: 2, label: '2 комнаты' },
  { value: 3, label: '3+' },
]

function WarmCard({ entry, near }: { entry: FeedEntry; near: { lat: number; lng: number } | null }) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)
  const dist =
    near && hasCoords(entry.item)
      ? formatDistance(distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number }))
      : null

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl bg-[#FFFFFF] shadow-[0_10px_30px_-24px_rgba(80,40,10,.5)] ring-1 ring-[#EFE2D5] transition active:scale-[.995]">
      <div className="relative aspect-[4/3] shrink-0 overflow-hidden bg-[#F3E7DA]">
        <Link to={listingHref(card)}>
          {card.photo ? (
            <img
              src={card.photo}
              alt={card.title}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#F3E7DA] to-[#FBF7F2]" />
          )}
        </Link>

        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {card.tag && (
              <span className="rounded-full bg-[#FFFFFF]/90 px-2 py-0.5 text-[10.5px] font-semibold text-[#7C2D12] shadow-sm">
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

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent px-3 pb-2.5 pt-10">
          <span className="block truncate text-[19px] font-extrabold leading-none tracking-tight text-white">
            {card.price}
          </span>
          {drop && (
            <span className="mt-1 inline-flex rounded-full bg-[#ECFDF5]0 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
              −{drop.diff} BYN
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        {card.meta.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {card.meta.map((value, index) => (
              <span
                key={value}
                className="inline-flex items-center gap-1 rounded-full bg-[#F6EEE6] px-2 py-0.5 text-[11.5px] font-medium text-[#8A5A3B]"
              >
                {index === 0 && <BedDouble size={11} />}
                {index === 1 && <Ruler size={11} />}
                {value}
              </span>
            ))}
          </div>
        )}

        <h3 className="mt-2 line-clamp-2 text-[15px] font-semibold leading-snug text-[#0F172A]">{card.title}</h3>

        <div className="mt-auto flex items-center gap-1 pt-2 text-[12px] text-[#64748B]">
          <MapPin size={13} className="shrink-0 text-[#C9A98F]" />
          <span className="truncate">{[card.district, card.city].filter(Boolean).join(', ')}</span>
          <span className="shrink-0 text-[#94A3B8]">· {card.created}</span>
          {dist && (
            <span className="shrink-0 font-semibold" style={{ color: ACCENT }}>
              · {dist}
            </span>
          )}
          {card.rating !== null && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-semibold text-[#334155]">
              <Star size={11} className="fill-amber-400 text-amber-400" />
              {card.rating.toFixed(1)}
            </span>
          )}
        </div>
      </div>
    </article>
  )
}

export function DemoOne() {
  useDemoSurface(1)
  const [tab, setTab] = useState<DemoTab>('apartments')
  const [q, setQ] = useState('')
  const [rooms, setRooms] = useState<number | null>(null)
  const [sort, setSort] = useState<FeedFilters['sort']>('new')
  const [view, setView] = useState<'list' | 'map'>('list')
  const nearby = useNearby()
  const { items, loading, error, city } = useDemoFeed(tab, q)
  const { count } = useBookmarks()

  const visible = useMemo(() => {
    let base = items
    if (tab === 'apartments' && rooms !== null) {
      base = base.filter(
        (entry) =>
          entry.kind === 'apartment' && (rooms === 3 ? (entry.item.rooms ?? 0) >= 3 : entry.item.rooms === rooms),
      )
    }
    if (nearby.near && nearby.filterRadius) {
      base = base.filter(
        (entry) =>
          hasCoords(entry.item) &&
          distanceKm(nearby.near as { lat: number; lng: number }, {
            lat: entry.item.lat as number,
            lng: entry.item.lng as number,
          }) <=
            nearby.radius / 1000,
      )
    }
    return sortEntries(base, sort, nearby.near)
  }, [items, rooms, tab, sort, nearby.near, nearby.filterRadius, nearby.radius])

  return (
    <div className="min-h-screen bg-[#FBF7F2] text-[#0F172A]">
      <div className="sticky top-0 z-30 border-b border-[#EFE2D5] bg-[#FBF7F2]/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className="grid h-9 w-9 place-items-center rounded-xl text-[15px] font-black text-white"
              style={{ backgroundColor: ACCENT }}
            >
              A
            </span>
            <div className="leading-tight">
              <p className="text-[15px] font-extrabold tracking-tight">Avizo</p>
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#A98467]">вариант 1 · тёплый</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-semibold text-[#334155] ring-1 ring-[#EFE2D5]">
              {city}
            </span>
            <Link
              to="/profile/bookmarks"
              className="relative grid h-9 w-9 place-items-center rounded-full bg-[#FFFFFF] ring-1 ring-[#EFE2D5]"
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
      </div>

      <div className="mx-auto w-full max-w-5xl px-4 pb-16">
        <div className="mt-4 rounded-3xl bg-[#F3E7DA] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A98467]">Лента города</p>
          <h1 className="mt-1 text-[25px] font-extrabold leading-tight tracking-tight">Квартиры и мастера рядом</h1>
          <div className="mt-3 flex items-center gap-2 rounded-full bg-[#FFFFFF] px-4 py-2.5 ring-1 ring-[#E7D5C4]">
            <Search size={16} className="text-[#B08968]" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Город, район или услуга"
              className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#94A3B8]"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Очистить">
                <X size={15} className="text-[#94A3B8]" />
              </button>
            )}
          </div>
        </div>

        <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
          {DEMO_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-2 text-[12.5px] font-semibold transition',
                tab === item.key ? 'text-white shadow-sm' : 'bg-[#FFFFFF] text-[#475569] ring-1 ring-[#EFE2D5]',
              )}
              style={tab === item.key ? { backgroundColor: ACCENT } : undefined}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'apartments' && (
          <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
            {ROOM_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setRooms(chip.value)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium transition',
                  rooms === chip.value ? 'bg-[#7C2D12] text-white' : 'bg-[#F6EEE6] text-[#8A5A3B]',
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2">
          <p className="text-[12.5px] text-[#64748B]">
            {loading
              ? 'Загружаем объявления…'
              : `${visible.length} ${plural(visible.length, 'объявление', 'объявления', 'объявлений')}`}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as FeedFilters['sort'])}
              className="rounded-full bg-[#FFFFFF] px-2.5 py-1.5 text-[12px] font-semibold text-[#334155] outline-none ring-1 ring-[#EFE2D5]"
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
                    ? 'bg-[#F6EEE6] text-[#8A5A3B] ring-1 ring-[#E7D5C4]'
                    : 'bg-[#FFFFFF] text-[#475569] ring-1 ring-[#EFE2D5]',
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
                view === 'map' ? 'text-white' : 'bg-[#FFFFFF] text-[#334155] ring-1 ring-[#EFE2D5]',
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
                    ? 'bg-[#7C2D12] text-white'
                    : 'bg-[#FFFFFF] text-[#8A5A3B] ring-1 ring-[#EFE2D5]',
                )}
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
          <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-[#EFE2D5]">
            <Suspense fallback={<div className="h-[380px] animate-pulse bg-[#F3E7DA]" />}>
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
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-[300px] animate-pulse rounded-2xl bg-[#F3E7DA]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 md:grid-cols-3">
            {visible.map((entry) => (
              <WarmCard key={`${entry.kind}-${entry.item.id}`} entry={entry} near={nearby.near} />
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B]">
          <span>Демо-дизайн 1. Данные и функции настоящие.</span>
          <div className="flex items-center gap-2">
            <Link
              to="/demo-2"
              className="rounded-full px-3 py-1.5 font-semibold text-white"
              style={{ backgroundColor: ACCENT }}
            >
              Вариант 2 →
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
