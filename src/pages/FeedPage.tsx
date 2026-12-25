import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, Bell, BellRing, ChevronDown, List, Locate, MapIcon, SearchX, SlidersHorizontal, X } from 'lucide-react'
import type { Ad, FeedEntry, FeedFilters, TabKey } from '../lib/types'
import { emptyFilters } from '../lib/types'
import { ALL_CITIES, categoriesForTab, categoryLabel, cityIn, cityLabel } from '../lib/constants'
import { presetLabel, type FeedPreset } from '../lib/presets'
import { useCity } from '../hooks/useCity'
import { RADIUS_OPTIONS, parseNearParam, useNearby } from '../hooks/useNearby'
import { useAuth } from '../hooks/useAuth'
import { useSavedSearches } from '../hooks/useSavedSearches'
import { setPageRobots, useSeo, useSiteMeta } from '../lib/seo'
import { listingPath } from '../lib/slug'
import {
  errorMessage,
  FEED_PAGE_SIZE,
  fetchApartments,
  fetchDeals,
  fetchFeedAds,
  fetchServices,
  fetchCityStats,
  fetchStories,
  interleaveAds,
  sortEntries,
  type CityStats,
} from '../lib/queries'
import { Stories } from '../components/Stories'
import { SearchBar } from '../components/SearchBar'
import { FiltersSheet, countActiveFilters } from '../components/FiltersSheet'
import { AdFeedCard, EntryCard } from '../components/ListingCards'
import { EntryRow } from '../components/EntryRow'
import { FeedSections } from '../components/FeedSections'
import { HomeHero } from '../components/HomeHero'
import { CitySummary } from '../components/CitySummary'
import { FeedSkeleton } from '../components/ui/Skeleton'
import { EmptyState } from '../components/ui/EmptyState'
import { Pagination } from '../components/ui/Pagination'
import { BackButton } from '../components/BackButton'
import { AuthSheet } from '../components/AuthSheet'
import { SaveSearchSheet } from '../components/SaveSearchSheet'
import { hasCoords, distanceKm } from '../lib/geo'
import { cn, plural } from '../lib/utils'

const ListingsMap = lazy(() => import('../components/ListingsMap'))

// Радиус ищем по всему городу, а не по одной странице ленты.
const NEARBY_FETCH_SIZE = 600

const TAB_META: Record<TabKey, { title: string; subtitle: string; placeholder: string; kind: string; empty: string }> = {
  home: {
    title: 'Квартиры',
    subtitle: 'Продажа и аренда: долгосрочно и посуточно',
    placeholder: 'Город, район или адрес',
    kind: 'apartment',
    empty: 'квартиру',
  },
  masters: {
    title: 'Мастера',
    subtitle: 'Ремонт, стройка, сантехника, электрика',
    placeholder: 'Например, сантехник или плитка',
    kind: 'repair',
    empty: 'мастера',
  },
  services: {
    title: 'Услуги',
    subtitle: 'Авто, красота, грузоперевозки, репетиторы',
    placeholder: 'Например, маникюр или грузчик',
    kind: 'service',
    empty: 'услугу',
  },
  deals: {
    title: 'Акции',
    subtitle: 'Скидки заведений и магазинов города',
    placeholder: 'Например, кофейня или скидка',
    kind: 'deal',
    empty: 'акцию',
  },
}

export function FeedPage({
  tab,
  citySlug,
  preset,
  deal,
  property,
  title,
  subtitle,
  jobs = false,
}: {
  tab: TabKey
  citySlug?: string
  preset?: FeedPreset
  deal?: 'sale' | 'rent_daily' | 'rent_long'
  property?: 'apartment' | 'house'
  title?: string
  subtitle?: string
  jobs?: boolean
}) {
  const navigate = useNavigate()
  const rowsView = import.meta.env.VITE_FEED_LAYOUT !== 'cards'
  const { city } = useCity()
  const [cityStats, setCityStats] = useState<CityStats | null>(null)
  const { user } = useAuth()
  const { rows: savedSearchRows } = useSavedSearches()
  useEffect(() => {
    if (city === ALL_CITIES) {
      setCityStats(null)
      return
    }
    let active = true
    fetchCityStats()
      .then((rows) => {
        if (active) setCityStats(rows.find((row) => row.city === city) ?? null)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [city])

  const topNewSearch = savedSearchRows.filter((row) => row.count > 0).sort((a, b) => b.count - a.count)[0]
  const baseMeta = TAB_META[tab]
  // Город в заголовке берём из адреса: на /apartments/ страница общенациональная,
  // даже если в localStorage остался выбранный город.
  const seoCity = citySlug && city !== ALL_CITIES ? cityIn(city) : 'Беларуси'
  // Городская страница квартир: запросы идут вида «снять квартиру в <городе>».
  const cityRentTitle = citySlug && tab === 'home' && !preset && !title ? `Снять квартиру в ${seoCity}` : ''
  const meta = title
    ? { ...baseMeta, title, subtitle: subtitle ?? baseMeta.subtitle }
    : jobs
      ? { ...baseMeta, title: 'Вакансии', subtitle: 'Работа в городах Беларуси' }
      : cityRentTitle
        ? { ...baseMeta, title: cityRentTitle }
        : baseMeta
  const site = useSiteMeta()
  const { pathname } = useLocation()
  const [seoParams] = useSearchParams()
  const seoPage = Math.max(1, Number(seoParams.get('page') ?? '1') || 1)
  // Главная страница: название и описание берём из админки целиком.
  const isRoot = pathname.replace(/\/+$/, '') === '' || pathname.replace(/\/+$/, '') === '/index.html'
  const presetTitle = preset ? presetLabel(preset, tab) : ''
  const tabPath = tab === 'home' ? 'apartments' : tab
  // Канонический адрес: городская страница собирается из города и вкладки,
  // остальные берут реальный путь - иначе /sale и /houses указывали на /apartments.
  const cleanPath = pathname.replace(/\/+$/, '') || '/'
  const seoPath = citySlug ? `/city/${citySlug}${tab === 'home' ? '' : `/${tabPath}`}` : cleanPath
  useSeo({
    title: isRoot
      ? site.title
      : presetTitle
        ? `${presetTitle} в ${seoCity} - ${site.name}`
        : cityRentTitle
          ? `${cityRentTitle} - аренда и продажа, фото и цены | ${site.name}`
          : `${meta.title} в ${seoCity} - ${site.name}`,
    description: isRoot
      ? site.description
      : presetTitle
        ? `${presetTitle} в ${seoCity}: актуальные объявления с фото, ценами и контактами на ${site.name}.`
        : cityRentTitle
          ? `${cityRentTitle}: объявления об аренде и продаже с фото, ценами в BYN и контактами владельцев. Без посредников на ${site.name}.`
          : `${meta.subtitle} в ${seoCity}. Актуальные объявления с фото, ценами и контактами на ${site.name}.`,
    path: preset ? `${seoPath}/${preset.slug}` : seoPath,
    query: seoPage > 1 ? `page=${seoPage}` : '',
  })

  const [searchParams, setSearchParams] = useSearchParams()
  const [filters, setFilters] = useState<FeedFilters>(() => ({
    ...emptyFilters,
    q: searchParams.get('q') ?? '',
    rooms: preset?.rooms
      ? [preset.rooms]
      : (searchParams.get('rooms') ?? '')
          .split(',')
          .map(Number)
          .filter((value) => Number.isFinite(value) && value > 0),
    priceMin: searchParams.get('priceMin') ?? '',
    priceMax: searchParams.get('priceMax') ?? '',
    category: preset?.category ?? searchParams.get('category') ?? '',
    district: searchParams.get('district') ?? '',
    rent: searchParams.get('rent') === 'day' ? 'day' : searchParams.get('rent') === 'month' ? 'month' : '',
    deal: deal ?? '',
    property: property ?? '',
    roomsMin: Number(searchParams.get('roomsMin') ?? '0') || 0,
    metro: searchParams.get('metro') ?? '',
    metroWalk: Number(searchParams.get('metroWalk') ?? '0') || 0,
    freshOnly: searchParams.get('fresh') === '1',
    ownerOnly: searchParams.get('owner') === '1',
    nearMetro: searchParams.get('metroNear') === '1',
  }))
  const [debouncedQ, setDebouncedQ] = useState('')
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [total, setTotal] = useState(0)
  const [ads, setAds] = useState<Ad[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mapView, setMapView] = useState(false)
  const nearby = useNearby(parseNearParam(searchParams.get('near')))
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [saveSearchOpen, setSaveSearchOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const [stories, setStories] = useState<Ad[]>([])
  const [storiesLoading, setStoriesLoading] = useState(true)

  const { district, priceMin, priceMax, category, sort, rent, freshOnly, ownerOnly, nearMetro } = filters
  const roomsKey = filters.rooms.join(',')
  const roomsMin = filters.roomsMin
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1)

  const goToPage = useCallback(
    (next: number) => {
      const params = new URLSearchParams(searchParams)
      if (next <= 1) params.delete('page')
      else params.set('page', String(next))
      setSearchParams(params, { replace: false })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [searchParams, setSearchParams],
  )

  // Все фильтры живут и в адресе: так ссылку можно переслать, а «Сбросить»
  // действительно чистит и состояние, и query string.
  useEffect(() => {
    const params = new URLSearchParams(searchParams)
    const put = (key: string, value: string | number | boolean) => {
      if (value === '' || value === false || value === 0) params.delete(key)
      else params.set(key, typeof value === 'boolean' ? '1' : String(value))
    }
    put('q', debouncedQ.trim())
    put('district', district.trim())
    put('rooms', roomsKey)
    put('roomsMin', roomsMin)
    put('priceMin', priceMin)
    put('priceMax', priceMax)
    put('category', category)
    put('rent', rent)
    put('metro', filters.metro)
    put('metroWalk', filters.metroWalk)
    put('fresh', freshOnly)
    put('owner', ownerOnly)
    put('metroNear', nearMetro)
    if (params.toString() !== searchParams.toString()) setSearchParams(params, { replace: true })
  }, [
    debouncedQ, district, roomsKey, roomsMin, priceMin, priceMax, category, rent,
    filters.metro, filters.metroWalk, freshOnly, ownerOnly, nearMetro,
    searchParams, setSearchParams,
  ])

  // город и раздел приходят из адреса: их смена и так сбрасывает страницу навигацией
  const filterSignature = [
    debouncedQ, district, roomsKey, roomsMin, priceMin, priceMax, category, sort,
    rent, deal, property, filters.metro, filters.metroWalk, freshOnly, ownerOnly, nearMetro,
  ].join('|')
  const lastSignature = useRef('')
  useEffect(() => {
    if (!lastSignature.current) {
      lastSignature.current = filterSignature
      return
    }
    if (filterSignature === lastSignature.current) return
    lastSignature.current = filterSignature
    // фильтры возвращают на первую страницу; параметры берём из актуального адреса,
    // иначе соседний эффект успевает вернуть page обратно
    if (page !== 1) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('page')
        return next
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [filterSignature, page, setSearchParams])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(filters.q), 350)
    return () => window.clearTimeout(timer)
  }, [filters.q])

  // preset приходит из адреса; объект пересоздаётся на каждый рендер, поэтому
  // реагируем только на смену slug и не затираем фильтры из query при монтировании.
  const presetSlug = useRef(preset?.slug)
  useEffect(() => {
    if (presetSlug.current === preset?.slug) return
    presetSlug.current = preset?.slug
    setFilters((prev) => ({
      ...prev,
      rooms: preset?.rooms ? [preset.rooms] : [],
      category: preset?.category ?? '',
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset?.slug])

  useEffect(() => {
    let active = true
    setStoriesLoading(true)
    fetchStories(city)
      .then((data) => {
        if (active) setStories(data)
      })
      .catch(() => {
        if (active) setStories([])
      })
      .finally(() => {
        if (active) setStoriesLoading(false)
      })
    return () => {
      active = false
    }
  }, [city])

  const load = useCallback(async () => {
    const effective: FeedFilters = {
      ...emptyFilters,
      q: debouncedQ,
      district,
      rooms: roomsKey ? roomsKey.split(',').map(Number) : [],
      roomsMin,
      priceMin,
      priceMax,
      category,
      rent,
      deal: deal ?? '',
      property: property ?? '',
      sort,
      freshOnly,
      ownerOnly,
      nearMetro,
    }
    const wholeCity = Boolean(nearby.near) || sort === 'near'
    const pageArg = wholeCity ? 1 : page
    const pageSize = wholeCity ? NEARBY_FETCH_SIZE : FEED_PAGE_SIZE
    const [result, feedAds] = await Promise.all([
      (async () => {
        if (tab === 'home') {
          const data = await fetchApartments(city, effective, pageArg, pageSize)
          return { items: data.items.map((item): FeedEntry => ({ kind: 'apartment', item })), total: data.total }
        }
        if (tab === 'masters' || tab === 'services') {
          const data = await fetchServices(tab === 'masters' ? 'repair' : 'other', city, effective, pageArg, pageSize, jobs)
          return { items: data.items.map((item): FeedEntry => ({ kind: 'service', item })), total: data.total }
        }
        const data = await fetchDeals(city, effective, pageArg, pageSize)
        return { items: data.items.map((item): FeedEntry => ({ kind: 'deal', item })), total: data.total }
      })(),
      fetchFeedAds(tab, city),
    ])
    return { items: sortEntries(result.items, sort, nearby.near), total: result.total, ads: feedAds }
  }, [city, tab, jobs, debouncedQ, district, roomsKey, roomsMin, priceMin, priceMax, category, sort, rent, deal, property, page, reloadKey, nearby.near, freshOnly, ownerOnly, nearMetro])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    load()
      .then((result) => {
        if (!active) return
        if (page > 1 && result.items.length === 0) {
          goToPage(1)
          return
        }
        setEntries(result.items)
        setTotal(result.total)
        setAds(result.ads)
      })
      .catch((loadError) => {
        if (!active) return
        if (page > 1) {
          goToPage(1)
          return
        }
        setEntries([])
        setTotal(0)
        setAds([])
        setError(errorMessage(loadError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [load])

  useEffect(() => {
    if (sort === 'near' && !nearby.near && !nearby.busy && !nearby.error) nearby.locate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, nearby.near])

  const visibleEntries = useMemo(() => {
    if (!nearby.near || !nearby.filterRadius) return entries
    return entries.filter(
      (entry) =>
        hasCoords(entry.item) &&
        distanceKm(nearby.near!, { lat: entry.item.lat as number, lng: entry.item.lng as number }) <=
          nearby.radius / 1000,
    )
  }, [entries, nearby.near, nearby.filterRadius, nearby.radius])

  const rows = interleaveAds(visibleEntries, page === 1 && !nearby.filterRadius ? ads : [], 5)
  const activeFilters = countActiveFilters(filters, tab)
  const categories = categoriesForTab(tab)

  const resetFilters = () => setFilters({ ...emptyFilters, deal: deal ?? '', property: property ?? '' })

  // Пустой раздел не индексируем: тонкая страница без объявлений бесполезна.
  const thinPage = !loading && !error && total === 0 && activeFilters === 0 && seoPage === 1 && !preset
  useEffect(() => setPageRobots(thinPage), [thinPage])

  return (
    <div>
      {rowsView && (
        <div className="px-4 pt-4 lg:px-6">
          <HomeHero heading="div" />
        </div>
      )}

      <Stories stories={stories} loading={storiesLoading} />

      {user && topNewSearch && (
        <div className="mx-4 mt-3 flex items-center gap-2.5 rounded-2xl bg-brand-50 px-3.5 py-3 ring-1 ring-brand-100 lg:mx-6">
          <BellRing size={16} className="shrink-0 text-brand-600" />
          <p className="min-w-0 flex-1 text-[14.5px] leading-snug text-brand-900">
            Новое по подборке «{topNewSearch.search.title}»: {topNewSearch.count}{' '}
            {plural(topNewSearch.count, 'объявление', 'объявления', 'объявлений')}
          </p>
          <Link to="/profile/searches" className="shrink-0 text-[14px] font-semibold text-brand-700">
            Показать
          </Link>
        </div>
      )}

      <div className="px-4 pt-3 lg:px-6">
        <div className={rowsView ? 'lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start lg:gap-6' : undefined}>
          {rowsView && <FeedSections />}
          <div className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BackButton />
            <div className="min-w-0">
              <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-slate-900 lg:truncate">
                {presetTitle || meta.title}
              </h1>
              <p className="mt-0.5 truncate text-[14.5px] text-slate-500">{meta.subtitle}</p>
            </div>
          </div>
          <span className="mb-0.5 chip shrink-0 bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5">
            {cityLabel(city)}
          </span>
        </div>

        {cityStats && cityTotal(cityStats) > 0 && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[14px] text-slate-500">
            <span className="font-semibold text-slate-700">
              {cityTotal(cityStats)} {plural(cityTotal(cityStats), 'объявление', 'объявления', 'объявлений')}
            </span>
            {cityStats.newDay > 0 && (
              <>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />+{cityStats.newDay} за сутки
                </span>
              </>
            )}
          </p>
        )}

        <div className="mt-3.5">
          <SearchBar
            value={filters.q}
            onChange={(value) => setFilters((prev) => ({ ...prev, q: value }))}
            placeholder={meta.placeholder}
            onOpenFilters={() => setFiltersOpen(true)}
            activeFilters={activeFilters}
            tab={tab}
          />
        </div>

        {tab === 'services' && (
          <div className="mt-2.5 flex gap-1.5">
            <Link
              to="/services/"
              className={jobs ? 'chip bg-slate-100 text-slate-600' : 'chip bg-brand-600 text-white'}
            >
              Услуги
            </Link>
            <Link
              to="/services/vacancies/"
              className={jobs ? 'chip bg-brand-600 text-white' : 'chip bg-slate-100 text-slate-600'}
            >
              Вакансии
            </Link>
          </div>
        )}

        <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
          <QuickFilter
            active={freshOnly}
            onClick={() => setFilters((prev) => ({ ...prev, freshOnly: !prev.freshOnly }))}
          >
            За сутки
          </QuickFilter>
          {tab === 'home' && (
            <QuickFilter
              active={nearMetro}
              onClick={() => setFilters((prev) => ({ ...prev, nearMetro: !prev.nearMetro }))}
            >
              У метро
            </QuickFilter>
          )}
          {tab === 'home' && (
            <QuickFilter
              active={ownerOnly}
              onClick={() => setFilters((prev) => ({ ...prev, ownerOnly: !prev.ownerOnly }))}
            >
              Собственник
            </QuickFilter>
          )}
        </div>

        {activeFilters > 0 && (
          <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
            {district && (
              <FilterChip
                label={district}
                onRemove={() => setFilters((prev) => ({ ...prev, district: '' }))}
              />
            )}
            {filters.rooms.length > 0 && (
              <FilterChip
                label={`${filters.rooms.join(', ')} комн.`}
                onRemove={() => setFilters((prev) => ({ ...prev, rooms: [] }))}
              />
            )}
            {roomsMin > 0 && (
              <FilterChip
                label={roomsMin >= 4 ? '4+ комн.' : `${roomsMin} комн.`}
                onRemove={() => setFilters((prev) => ({ ...prev, roomsMin: 0 }))}
              />
            )}
            {(priceMin || priceMax) && (
              <FilterChip
                label={`${priceMin ? `от ${priceMin}` : ''}${priceMin && priceMax ? ' ' : ''}${priceMax ? `до ${priceMax}` : ''} BYN`}
                onRemove={() => setFilters((prev) => ({ ...prev, priceMin: '', priceMax: '' }))}
              />
            )}
            {category && (
              <FilterChip
                label={categoryLabel(tab, category)}
                onRemove={() => setFilters((prev) => ({ ...prev, category: '' }))}
              />
            )}
            {rent && (
              <FilterChip
                label={rent === 'day' ? 'Посуточно' : 'Длительно'}
                onRemove={() => setFilters((prev) => ({ ...prev, rent: '' }))}
              />
            )}
            {filters.metro && (
              <FilterChip
                label={`м. ${filters.metro}`}
                onRemove={() => setFilters((prev) => ({ ...prev, metro: '' }))}
              />
            )}
            {filters.metroWalk > 0 && (
              <FilterChip
                label={`до ${filters.metroWalk} мин до метро`}
                onRemove={() => setFilters((prev) => ({ ...prev, metroWalk: 0 }))}
              />
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="chip shrink-0 bg-slate-900 text-white"
            >
              <X size={11} />
              Сбросить
            </button>
          </div>
        )}

        {tab === 'home' && deal && property !== 'house' && (
          <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
            {([
              [0, 'Любое число'],
              [1, '1 комната'],
              [2, '2 комнаты'],
              [3, '3 комнаты'],
              [4, '4+ комнаты'],
            ] as const).map(([value, label]) => {
              const exact = value > 0 && value < 4
              const active = exact
                ? roomsMin === 0 && filters.rooms.length === 1 && filters.rooms[0] === value
                : roomsMin === value
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      rooms: exact ? [value] : [],
                      roomsMin: value === 4 ? 4 : 0,
                    }))
                  }
                  aria-pressed={active}
                  className={cn(
                    'chip shrink-0',
                    active ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200',
                  )}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}

        {tab === 'home' && !deal && (
          <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4">
            {([
              ['', 'Все'],
              ['month', 'Длительно'],
              ['day', 'Посуточно'],
            ] as const).map(([value, label]) => (
              <button
                key={value || 'all'}
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, rent: value }))}
                aria-pressed={rent === value}
                className={cn(
                  'chip shrink-0',
                  rent === value ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!user) {
                setAuthOpen(true)
                return
              }
              setSaveSearchOpen(true)
            }}
            className="flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-[14.5px] font-semibold text-brand-700 ring-1 ring-brand-100 transition active:scale-[.98]"
          >
            <Bell size={14} />
            Следить за поиском
          </button>
          <Link to="/profile/searches" className="text-[14px] font-semibold text-slate-500">
            Мои подборки
          </Link>
        </div>

        {nearby.filterRadius && (
          <div className="no-scrollbar -mx-4 mt-2 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5">
            {RADIUS_OPTIONS.map((option) => (
              <button
                key={option.meters}
                type="button"
                onClick={() => nearby.setRadius(option.meters)}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-[14px] font-semibold transition',
                  nearby.radius === option.meters
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200',
                )}
              >
                {option.label}
              </button>
            ))}
            <button
              type="button"
              onClick={nearby.clear}
              className="shrink-0 rounded-full px-3 py-1.5 text-[14px] font-semibold text-slate-500"
            >
              Сбросить
            </button>
          </div>
        )}
        {nearby.error && <p className="mt-2 text-[14px] text-rose-600">{nearby.error}</p>}

        <div className="mb-3 mt-4 flex items-center justify-between gap-2">
          <p className="text-[14.5px] text-slate-500">
            {loading
              ? 'Загружаем объявления…'
              : nearby.filterRadius
                ? `${visibleEntries.length} ${plural(visibleEntries.length, 'объявление', 'объявления', 'объявлений')} в радиусе ${nearby.label}`
                : `${total} ${plural(total, 'объявление', 'объявления', 'объявлений')}${
                    debouncedQ ? ` по запросу «${debouncedQ}»` : ''
                  }`}
          </p>
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!nearby.near) nearby.locate({ filter: true })
                else if (!nearby.filterRadius) nearby.setFilterRadius(true)
                else nearby.clear()
              }}
              aria-pressed={nearby.filterRadius}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[14px] font-semibold transition',
                nearby.filterRadius
                  ? 'bg-brand-600 text-white'
                  : nearby.near
                    ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-100'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 active:scale-[.98]',
              )}
            >
              {nearby.filterRadius ? <X size={13} /> : <Locate size={13} />}
              {nearby.filterRadius ? nearby.label : nearby.busy ? 'Ищем…' : 'Рядом'}
            </button>
            <button
              type="button"
              onClick={() => setMapView((value) => !value)}
              aria-pressed={mapView}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[14px] font-semibold transition active:scale-[.98]',
                mapView
                  ? 'bg-brand-600 text-white'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200',
              )}
            >
              {mapView ? <List size={13} /> : <MapIcon size={13} />}
              {mapView ? 'Списком' : 'Карта'}
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="flex min-w-0 items-center gap-1 text-[14px] font-semibold text-slate-600"
            >
              <SlidersHorizontal size={13} className="shrink-0" />
              <span className="truncate">
                {sort === 'new'
                  ? 'Сначала новые'
                  : sort === 'near'
                    ? 'Ближайшие'
                    : sort === 'price_asc'
                      ? 'Сначала дешёвые'
                      : sort === 'price_desc'
                        ? 'Сначала дорогие'
                        : 'По рейтингу'}
              </span>
              <ChevronDown size={13} className="shrink-0" />
            </button>
          </div>
        </div>

        {loading ? (
          <FeedSkeleton count={4} />
        ) : error ? (
          <div className="card mt-2 p-5 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-500">
              <AlertCircle size={22} />
            </div>
            <p className="mt-3 text-[16px] font-semibold text-slate-800">Не удалось загрузить ленту</p>
            <p className="mt-1 text-[14.5px] leading-relaxed text-slate-500">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              className="btn-soft mx-auto mt-4 px-4 py-2 text-[15px]"
            >
              Повторить
            </button>
          </div>
        ) : nearby.filterRadius && entries.length > 0 && visibleEntries.length === 0 ? (
          <EmptyState
            icon={<SearchX size={30} />}
            title={`В радиусе ${nearby.label} пусто`}
            description="Попробуйте больший радиус или снимите фильтр - покажем все объявления города."
            actionLabel="Увеличить радиус"
            onAction={() => nearby.setRadius(Math.min(5000, nearby.radius * 3))}
            secondary={
              <button type="button" onClick={nearby.clear} className="text-[14.5px] font-semibold text-brand-600">
                Сбросить радиус
              </button>
            }
          />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<SearchX size={30} />}
            title="Пока здесь пусто"
            description={
              debouncedQ || activeFilters > 0
                ? 'По вашему запросу ничего не нашлось. Попробуйте изменить фильтры или город.'
                : `Станьте первым, кто разместит ${property === 'house' ? 'дом' : meta.empty} в ${cityIn(city)}.`
            }
            actionLabel="Разместить первым"
            onAction={() => navigate(`/new?kind=${meta.kind}`)}
            secondary={
              activeFilters > 0 ? (
                <button type="button" onClick={resetFilters} className="text-[14.5px] font-semibold text-brand-600">
                  Сбросить фильтры
                </button>
              ) : undefined
            }
          />
        ) : mapView ? (
          <Suspense fallback={<div className="h-[420px] animate-pulse rounded-2xl bg-slate-100" />}>
            <ListingsMap
              entries={visibleEntries}
              city={city}
              near={nearby.near}
              radius={nearby.filterRadius ? nearby.radius : 0}
              radiusLabel={nearby.label}
              onOpen={(entry) => navigate(listingPath(entry.kind, entry.item.id, entry.item.title))}
            />
          </Suspense>
        ) : (
          <div>
            <div
              className={
                rowsView
                  ? 'flex flex-col gap-2.5'
                  : 'grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4'
              }
            >
              {rows.map((row, index) =>
                row.kind === 'ad' ? (
                  rowsView ? (
                    <div key={`ad-${row.item.id}-${index}`} className="mx-auto w-full max-w-[520px]">
                      <AdFeedCard ad={row.item} />
                    </div>
                  ) : (
                    <AdFeedCard key={`ad-${row.item.id}-${index}`} ad={row.item} />
                  )
                ) : rowsView ? (
                  <EntryRow
                    key={`${row.kind}-${row.item.id}`}
                    entry={row}
                    near={nearby.near}
                    index={index}
                    onOpen={() => navigate(listingPath(row.kind, row.item.id, row.item.title))}
                  />
                ) : (
                  <EntryCard
                    key={`${row.kind}-${row.item.id}`}
                    entry={row}
                    near={nearby.near}
                    onOpen={() => navigate(listingPath(row.kind, row.item.id, row.item.title))}
                  />
                ),
              )}
            </div>
            {!nearby.filterRadius && sort !== 'near' && (
              <Pagination page={page} pageSize={FEED_PAGE_SIZE} total={total} onChange={goToPage} />
            )}
            {nearby.filterRadius ? (
              <div className="pb-2 text-center">
                <p className="text-[13.5px] text-slate-400">
                  Показаны объявления в радиусе {nearby.label} из всех актуальных в городе
                </p>
              </div>
            ) : total <= FEED_PAGE_SIZE && (
              <div className="pb-2 text-center">
                <p className="text-[13.5px] text-slate-400">
                  {categories.length > 0 && activeFilters === 0
                    ? 'Показаны все актуальные объявления города'
                    : 'Это все объявления по вашему запросу'}
                </p>
              </div>
            )}
          </div>
        )}
          </div>
        </div>
      </div>

      {citySlug && tab === 'home' && <CitySummary city={city} />}

      <FiltersSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        tab={tab}
        city={city}
        filters={filters}
        onApply={setFilters}
      />


      <SaveSearchSheet
        open={saveSearchOpen}
        onClose={() => setSaveSearchOpen(false)}
        tab={tab}
        city={city}
        filters={filters}
      />

      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}

function QuickFilter({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        active
          ? 'chip shrink-0 bg-brand-600 text-white'
          : 'chip shrink-0 bg-white text-slate-600 ring-1 ring-slate-200'
      }
    >
      {children}
    </button>
  )
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="chip shrink-0 bg-brand-50 text-brand-700 ring-1 ring-brand-600/10"
    >
      {label}
      <X size={11} />
    </button>
  )
}

function cityTotal(stats: CityStats) {
  return stats.flats + stats.masters + stats.services + stats.jobs + stats.deals
}
