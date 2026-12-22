import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Home as HomeIcon, MapPin, Percent, Search, ShieldCheck, TrendingUp, Wrench } from 'lucide-react'
import { emptyFilters, type FeedEntry } from '../lib/types'
import { POPULAR_CITIES } from '../lib/constants'
import { formatNumber, formatPrice, realPhotos, unitLabel } from '../lib/utils'
import { SuggestionPanel } from './SuggestionPanel'
import { addRecentSearch, clearRecentSearches, readRecentSearches } from '../lib/searchHistory'
import { buildSuggestions } from '../lib/searchSuggest'
import {
  fetchApartments,
  fetchLatestEntries,
  fetchListingCounts,
  fetchServices,
  fetchSiteStats,
  type ListingCounts,
  type SiteStats,
} from '../lib/queries'
import { useCity } from '../hooks/useCity'
import { SafeImage } from './SafeImage'

type FlatEntry = Extract<FeedEntry, { kind: 'apartment' }>
type ServiceEntry = Extract<FeedEntry, { kind: 'service' }>

function entryHref(entry: FeedEntry): string {
  if (entry.kind === 'apartment') return `/listing/apartment/${entry.item.id}/`
  if (entry.kind === 'service') return `/listing/service/${entry.item.id}/`
  return '/deals/'
}

function tickerText(entry: FeedEntry): string {
  if (entry.kind === 'apartment') {
    const item = entry.item
    const what = item.rooms ? `${item.rooms}-к квартира` : item.property_type === 'house' ? 'Дом' : 'Квартира'
    const where = item.district ? `, ${item.district}` : `, ${item.city}`
    const size = item.area ? `, ${Math.round(item.area)} м²` : ''
    return `${what}${where}${size} · ${formatNumber(item.price)} BYN`
  }
  if (entry.kind === 'service') {
    const item = entry.item
    return `${item.title} · ${item.price_from ? `от ${formatNumber(item.price_from)} BYN` : item.city}`
  }
  return entry.item.title
}

/** Верхний блок: обложка с превью объявления, счётчики и бегущая строка. */
export function HomeHero({ heading = 'h1' }: { heading?: 'h1' | 'div' } = {}) {
  const Heading = heading
  const navigate = useNavigate()
  const { city, setCity } = useCity()
  const [query, setQuery] = useState('')
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [suggestActive, setSuggestActive] = useState(-1)
  const [recents, setRecents] = useState<string[]>([])
  const searchRef = useRef<HTMLDivElement>(null)

  const suggestions = useMemo(() => buildSuggestions(query, recents), [query, recents])

  useEffect(() => {
    if (!suggestOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!searchRef.current?.contains(event.target as Node)) setSuggestOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [suggestOpen])
  const [heroFlat, setHeroFlat] = useState<FlatEntry | null>(null)
  const [heroMaster, setHeroMaster] = useState<ServiceEntry | null>(null)
  const [counts, setCounts] = useState<ListingCounts | null>(null)
  const [siteStats, setSiteStats] = useState<SiteStats | null>(null)
  const [ticker, setTicker] = useState<FeedEntry[]>([])

  useEffect(() => {
    let active = true
    void (async () => {
      const head = await fetchApartments(city, emptyFilters, 1, 1).catch(() => null)
      const total = head?.total ?? 0
      if (!total) return
      const pageSize = 6
      const offset = Math.floor(Math.random() * total)
      const window = await fetchApartments(city, emptyFilters, Math.floor(offset / pageSize) + 1, pageSize).catch(() => null)
      const items = window?.items ?? []
      if (!items.length) return
      const withPhoto = items.filter((item) => realPhotos(item.photos).length > 0)
      const pool = withPhoto.length ? withPhoto : items
      const item = pool[Math.floor(Math.random() * pool.length)]
      if (active) setHeroFlat({ kind: 'apartment', item })
    })()
    void fetchServices('repair', city, emptyFilters, 1, 1)
      .then((data) => {
        if (active && data.items[0]) setHeroMaster({ kind: 'service', item: data.items[0] })
      })
      .catch(() => undefined)
    void fetchListingCounts()
      .then((value) => {
        if (active) setCounts(value)
      })
      .catch(() => undefined)
    void fetchSiteStats()
      .then((value) => {
        if (active) setSiteStats(value)
      })
      .catch(() => undefined)
    void fetchLatestEntries(city, 18)
      .then((items) => {
        if (active) setTicker(items)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [city])

  const goSearch = (value: string) => {
    const q = value.trim()
    if (q) addRecentSearch(q)
    navigate(q ? `/apartments?q=${encodeURIComponent(q)}` : '/apartments')
  }

  const pickSuggestion = (text: string) => {
    setQuery(text)
    addRecentSearch(text)
    setRecents(readRecentSearches())
    setSuggestOpen(false)
    setSuggestActive(-1)
    goSearch(text)
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setSuggestOpen(false)
    goSearch(query)
  }

  const totalListings = siteStats?.total ?? 0
  const newToday = siteStats?.newDay ?? 0
  const mastersServices = counts ? counts.masters + counts.services : 0

  return (
    <>
      <section className="relative rounded-[26px] hero-cover px-4 pb-16 pt-5 text-white shadow-xl shadow-brand-900/30 ring-1 ring-white/10 sm:px-6 lg:px-9 lg:pb-24 lg:pt-8">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]">
          <div className="absolute inset-0 bg-[radial-gradient(110%_90%_at_6%_-12%,rgba(255,255,255,0.26),transparent_58%)]" />
          <div className="absolute -right-24 top-1/4 h-72 w-72 rounded-full bg-violet-400/25 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-sky-300/20 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-white/40" />
        </div>

        <div className="relative grid gap-7 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:gap-10">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-[12.5px] font-bold uppercase tracking-[0.13em] text-white/85 ring-1 ring-white/20">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" />
              </span>
              LIVE · поток объявлений всей Беларуси
            </span>

            <Heading className="mt-3 text-[32px] font-extrabold leading-[1.05] tracking-tight sm:text-[38px] lg:text-[48px]">
              <span className="hero-shimmer-light">Всё нужное</span>{' '}
              <span className="hero-shimmer">в одном потоке</span>
            </Heading>

            <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-white/80 lg:text-[17px]">
              Квартиры от собственников, проверенные мастера, услуги и акции города. Живая лента, которая знает,
              что происходит рядом с вами.
            </p>

            <div className="relative mt-5" ref={searchRef}>
            <form onSubmit={submit}>
              <div className="hero-search flex items-center gap-2 rounded-2xl bg-white p-1.5 pl-3.5 shadow-lg shadow-brand-950/25 ring-1 ring-white/60 transition focus-within:ring-2 focus-within:ring-white">
                <Search size={18} className="shrink-0 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setSuggestOpen(true)
                    setSuggestActive(-1)
                  }}
                  onFocus={() => {
                    setRecents(readRecentSearches())
                    setSuggestOpen(true)
                  }}
                  onPointerDown={() => {
                    setRecents(readRecentSearches())
                    setSuggestOpen(true)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' && suggestions.length) {
                      event.preventDefault()
                      setSuggestOpen(true)
                      setSuggestActive((prev) => (prev + 1) % suggestions.length)
                    } else if (event.key === 'ArrowUp' && suggestions.length) {
                      event.preventDefault()
                      setSuggestActive((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
                    } else if (event.key === 'Enter') {
                      if (suggestActive >= 0 && suggestions[suggestActive]) {
                        event.preventDefault()
                        pickSuggestion(suggestions[suggestActive].text)
                      }
                    } else if (event.key === 'Escape') {
                      setSuggestOpen(false)
                      setSuggestActive(-1)
                    }
                  }}
                  placeholder="Квартира, мастер, услуга…"
                  aria-label="Поиск по объявлениям"
                  role="combobox"
                  aria-expanded={suggestOpen && suggestions.length > 0}
                  aria-autocomplete="list"
                  className="w-0 min-w-0 flex-1 bg-transparent py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2.5 text-[15.5px] font-semibold text-white transition hover:bg-brand-700 active:scale-[0.98] sm:px-4"
                >
                  <ArrowRight size={16} />
                  <span className="max-[359px]:hidden">Найти</span>
                </button>
              </div>
            </form>
            {suggestOpen && suggestions.length > 0 && (
              <SuggestionPanel
                items={suggestions}
                active={suggestActive}
                onPick={pickSuggestion}
                onHover={setSuggestActive}
                onClearRecents={() => {
                  clearRecentSearches()
                  setRecents([])
                }}
              />
            )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[13.5px] font-medium text-white/60">Популярное:</span>
              {POPULAR_CITIES.slice(0, 6).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCity(item)}
                  className={
                    item === city
                      ? 'rounded-full bg-white px-3 py-1.5 text-[14px] font-semibold text-brand-700'
                      : 'rounded-full bg-white/15 px-3 py-1.5 text-[14px] font-medium text-white transition hover:bg-white/25'
                  }
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13.5px] font-medium text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-300" /> Только проверенные продавцы
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-emerald-300" /> Без комиссий и посредников
              </span>
            </div>
          </div>

          <div className="relative hidden lg:block">
            <div className="hero-float-wrap relative mx-auto w-full max-w-[320px]">
              <div className="absolute -inset-5 rounded-[36px] bg-white/10 blur-2xl" aria-hidden />
              <div className="relative rounded-[26px] bg-white/15 p-2.5 ring-1 ring-white/25 backdrop-blur-md">
                <div className="flex items-center justify-between px-1.5 pb-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-white/70">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
                    avizo flow · лента города
                  </span>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-[13px]">
                    ♥
                  </span>
                </div>

                {heroFlat ? (
                  <Link to={`/listing/apartment/${heroFlat.item.id}/`} className="hero-preview block overflow-hidden rounded-[20px] bg-white shadow-xl">
                    <div className="relative aspect-[4/3] bg-slate-100">
                      <SafeImage
                        src={realPhotos(heroFlat.item.photos)[0] ?? null}
                        source={heroFlat.item.source}
                        alt={heroFlat.item.title}
                        variant="thumb"
                        sizes="330px"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-3">
                      <div className="text-[19px] font-extrabold leading-none text-slate-900">
                        {formatPrice(heroFlat.item.price, unitLabel(heroFlat.item.price_unit))}
                      </div>
                      <div className="mt-1 line-clamp-2 text-[14.5px] font-semibold leading-snug text-slate-700">
                        {heroFlat.item.title}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {heroFlat.item.is_owner && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[12px] font-bold text-emerald-700">
                            Собственник
                          </span>
                        )}
                        {heroFlat.item.rooms ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-600">
                            {heroFlat.item.rooms} комн.
                          </span>
                        ) : null}
                        {heroFlat.item.area ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-600">
                            {Math.round(heroFlat.item.area)} м²
                          </span>
                        ) : null}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold text-slate-600">
                          {heroFlat.item.city}
                        </span>
                      </div>
                    </div>
                  </Link>
                ) : (
                  <div className="rounded-[20px] bg-white/90 px-4 py-10 text-center text-[14px] font-semibold text-slate-500">
                    Загружаем объявления…
                  </div>
                )}
              </div>

              {heroMaster && (
                <div className="hero-float absolute -left-14 top-[74px] flex items-center gap-2 rounded-2xl bg-white px-2.5 py-2 shadow-xl ring-1 ring-slate-900/5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
                    <Check size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-bold leading-tight text-slate-900">Проверенный мастер</span>
                    <span className="block max-w-[148px] truncate text-[12.5px] leading-tight text-slate-500">
                      {heroMaster.item.title}
                    </span>
                  </span>
                </div>
              )}

              <div className="hero-float absolute -bottom-9 -right-4 flex items-center gap-2 rounded-2xl bg-white px-2.5 py-2 shadow-xl ring-1 ring-slate-900/5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-500 text-white">
                  <Percent size={14} />
                </span>
                <span>
                  <span className="block text-[13.5px] font-bold leading-tight text-slate-900">Без комиссии</span>
                  <span className="block text-[12.5px] leading-tight text-slate-500">напрямую от собственников</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="relative z-10 -mt-10 grid grid-cols-2 gap-2 px-1 sm:px-2 lg:-mt-12 lg:grid-cols-4 lg:gap-3 lg:px-5">
        {[
          { icon: HomeIcon, tone: 'from-brand-600 to-indigo-600', value: formatNumber(totalListings), label: 'активных объявлений' },
          { icon: TrendingUp, tone: 'from-emerald-500 to-teal-600', value: `+${formatNumber(newToday)}`, label: 'новых за 24 часа' },
          { icon: Wrench, tone: 'from-violet-500 to-purple-600', value: formatNumber(mastersServices), label: 'мастеров и услуг' },
          { icon: MapPin, tone: 'from-sky-500 to-blue-600', value: '6', label: 'городов и вся Беларусь' },
        ].map(({ icon: Icon, tone, value, label }) => (
          <div
            key={label}
            className="stat-card flex min-w-0 items-center gap-2 rounded-2xl bg-white p-2.5 shadow-[0_16px_30px_-20px_rgba(15,23,42,0.55)] ring-1 ring-slate-900/5 lg:gap-2.5 lg:p-3"
          >
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${tone} text-white lg:h-10 lg:w-10`}>
              <Icon size={17} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[17px] font-extrabold leading-none text-slate-900 lg:text-[20px]">
                {value}
              </span>
              <span className="mt-1 block text-[12.5px] font-medium leading-tight text-slate-500 lg:text-[13.5px]">
                {label}
              </span>
            </span>
          </div>
        ))}
      </div>

      {ticker.length > 0 && (
        <div className="ticker mt-6 rounded-[22px] bg-white/90 p-2 shadow-card ring-1 ring-slate-900/5 lg:flex lg:items-center lg:gap-2 lg:rounded-full lg:py-2 lg:pl-2 lg:pr-3">
          <span className="ticker-pill inline-flex shrink-0 items-center rounded-full px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.12em]">
            Сейчас в городе
          </span>
          <div className="ticker-fade relative mt-2 min-w-0 overflow-hidden lg:mt-0 lg:flex-1">
            <div className="ticker-track ticker-track--slow flex w-max items-center">
              {[...ticker, ...ticker].map((entry, index) => (
                <Link
                  key={`${entry.item.id}-${index}`}
                  to={entryHref(entry)}
                  className="flex shrink-0 items-center whitespace-nowrap text-[14px] font-medium text-slate-600 transition hover:text-brand-700"
                >
                  <span>{tickerText(entry)}</span>
                  <span className="mx-4 h-1 w-1 shrink-0 rounded-full bg-slate-300" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
