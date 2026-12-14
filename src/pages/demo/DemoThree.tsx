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

const ACCENT = '#0F766E'
const DARK = '#103B33'

function GreenRow({ entry, near }: { entry: FeedEntry; near: { lat: number; lng: number } | null }) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)
  const dist =
    near && hasCoords(entry.item)
      ? formatDistance(distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number }))
      : null

  return (
    <article className="relative flex gap-3 rounded-xl bg-[#FFFFFF] p-2.5 ring-1 ring-[#DDE8DF] transition hover:ring-[#A7D3C6] active:scale-[.995]">
      <Link to={listingHref(card)} className="relative shrink-0 overflow-hidden rounded-lg bg-[#E7EFE8]">
        {card.photo ? (
          <img src={card.photo} alt={card.title} loading="lazy" className="h-[104px] w-[104px] object-cover" />
        ) : (
          <div className="h-[104px] w-[104px] bg-gradient-to-br from-[#E7EFE8] to-[#F5F8F5]" />
        )}
        {card.tag && (
          <span className="absolute left-1 top-1 max-w-[96px] truncate rounded bg-[#FFFFFF]/90 px-1 py-0.5 text-[8.5px] font-bold uppercase tracking-tight text-[#0F766E]">
            {card.tag}
          </span>
        )}
      </Link>

      <div className="min-w-0 flex-1 pr-8">
        <div className="flex items-baseline gap-2">
          <p className="text-[17px] font-extrabold leading-none tracking-tight" style={{ color: DARK }}>
            {card.price}
          </p>
          {drop && (
            <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#047857]">
              −{drop.diff}
            </span>
          )}
        </div>
        <Link to={listingHref(card)} className="mt-1 block line-clamp-2 text-[13.5px] font-semibold leading-snug text-[#0F172A]">
          {card.title}
        </Link>
        <p className="mt-0.5 truncate text-[11.5px] text-[#64748B]">{card.meta.join(' · ')}</p>
        <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-[#64748B]">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin size={11} className="shrink-0 text-[#7FB5A6]" />
            <span className="truncate">{card.city}</span>
          </span>
          <span className="shrink-0 text-[#94A3B8]">{card.created}</span>
          {dist && (
            <span className="shrink-0 rounded-full bg-[#E7F4EF] px-2 py-0.5 font-semibold text-[#0F766E]">{dist}</span>
          )}
          {card.rating !== null && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-semibold text-[#334155]">
              <Star size={10} className="fill-amber-400 text-amber-400" />
              {card.rating.toFixed(1)}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        aria-label="В избранное"
        onClick={() => void toggle(card.kind, card.id)}
        className={cn(
          'absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full transition active:scale-90',
          saved ? 'bg-[#FFF1F2] text-[#F43F5E]' : 'bg-[#F1F6F2] text-[#64748B]',
        )}
      >
        <Heart size={14} fill={saved ? 'currentColor' : 'none'} />
      </button>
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
    <div className="min-h-screen bg-[#F5F8F5] text-[#0F172A]">
      <div className="bg-[#103B33] pb-8 text-white">
        <div className="mx-auto w-full max-w-4xl px-4 pt-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#34D399] text-[15px] font-black text-[#06251F]">
                A
              </span>
              <div className="leading-tight">
                <p className="text-[15px] font-extrabold tracking-tight">Avizo</p>
                <p className="text-[10px] uppercase tracking-[0.14em] text-white/50">вариант 3 · зелёный</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white/90 ring-1 ring-white/15">
                {city}
              </span>
              <Link
                to="/profile/bookmarks"
                className="relative grid h-9 w-9 place-items-center rounded-full bg-white/10 ring-1 ring-white/15"
              >
                <Heart size={16} />
                {count > 0 && (
                  <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#34D399] px-1 text-[10px] font-bold text-[#06251F]">
                    {count}
                  </span>
                )}
              </Link>
            </div>
          </div>

          <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto">
            {DEMO_TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  'shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition',
                  tab === item.key ? 'bg-[#FFFFFF] text-[#103B33]' : 'text-white/60',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-4xl px-4 pb-16">
        <div className="-mt-5 flex items-center gap-2 rounded-2xl bg-[#FFFFFF] px-4 py-3 shadow-[0_14px_30px_-24px_rgba(16,59,51,.55)] ring-1 ring-[#DDE8DF]">
          <Search size={17} className="text-[#0F766E]" />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Что ищем? Квартира, мастер, услуга"
            className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#94A3B8]"
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Очистить">
              <X size={15} className="text-[#94A3B8]" />
            </button>
          )}
        </div>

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
              className="rounded-full bg-[#FFFFFF] px-2.5 py-1.5 text-[12px] font-semibold text-[#334155] outline-none ring-1 ring-[#DDE8DF]"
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
                    ? 'bg-[#E7F4EF] text-[#0F766E] ring-1 ring-[#C6E5DA]'
                    : 'bg-[#FFFFFF] text-[#475569] ring-1 ring-[#DDE8DF]',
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
                view === 'map' ? 'text-white' : 'bg-[#FFFFFF] text-[#334155] ring-1 ring-[#DDE8DF]',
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
                    : 'bg-[#FFFFFF] text-[#0F766E] ring-1 ring-[#DDE8DF]',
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
          <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-[#DDE8DF]">
            <Suspense fallback={<div className="h-[380px] animate-pulse bg-[#E7EFE8]" />}>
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
          <div className="mt-4 grid gap-2.5 md:grid-cols-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-[124px] animate-pulse rounded-xl bg-[#E7EFE8]" />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid gap-2.5 md:grid-cols-2">
            {visible.map((entry) => (
              <GreenRow key={`${entry.kind}-${entry.item.id}`} entry={entry} near={nearby.near} />
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B]">
          <span>Демо-дизайн 3. Данные и функции настоящие.</span>
          <div className="flex items-center gap-2">
            <Link
              to="/demo-1"
              className="rounded-full px-3 py-1.5 font-semibold text-white"
              style={{ backgroundColor: ACCENT }}
            >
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
