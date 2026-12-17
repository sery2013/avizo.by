import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Briefcase, Building2, CalendarDays, Check, Home as HomeIcon, KeyRound, MapPin, Percent, Plus, Search, ShieldCheck, TrendingUp, Wrench } from 'lucide-react'
import { emptyFilters, type FeedEntry } from '../lib/types'
import { ALL_CITIES, POPULAR_CITIES } from '../lib/constants'
import { formatPrice, unitLabel } from '../lib/utils'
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
import { useSiteSettings } from '../hooks/useSiteSettings'
import { CompactEntryCard } from '../components/CompactEntryCard'
import { SafeImage } from '../components/SafeImage'
import { AuthSheet } from '../components/AuthSheet'

const SECTIONS: Array<{
  to: string
  title: string
  text: string
  icon: typeof Building2
  soft: string
  countKey: keyof ListingCounts | null
}> = [
  {
    to: '/sale',
    title: 'Продажа квартир',
    text: 'Вторичка и новостройки',
    icon: Building2,
    soft: 'bg-indigo-50 text-indigo-600',
    countKey: 'sale',
  },
  {
    to: '/daily',
    title: 'Квартиры на сутки',
    text: 'Посуточная аренда',
    icon: CalendarDays,
    soft: 'bg-sky-50 text-sky-600',
    countKey: 'daily',
  },
  {
    to: '/long-term',
    title: 'Аренда на срок',
    text: 'Квартиры на срок',
    icon: KeyRound,
    soft: 'bg-violet-50 text-violet-600',
    countKey: 'long',
  },
  {
    to: '/houses',
    title: 'Дома и коттеджи',
    text: 'Коттеджи и усадьбы',
    icon: HomeIcon,
    soft: 'bg-emerald-50 text-emerald-600',
    countKey: 'houses',
  },
  {
    to: '/masters',
    title: 'Мастера',
    text: 'Ремонт, сантехника',
    icon: Wrench,
    soft: 'bg-orange-50 text-orange-500',
    countKey: 'masters',
  },
  {
    to: '/services',
    title: 'Услуги',
    text: 'Авто, красота, груз',
    icon: Briefcase,
    soft: 'bg-amber-50 text-amber-600',
    countKey: 'services',
  },
  {
    to: '/deals',
    title: 'Акции',
    text: 'Скидки города',
    icon: Percent,
    soft: 'bg-rose-50 text-rose-500',
    countKey: 'deals',
  },
  {
    to: '/services/vacancies',
    title: 'Вакансии',
    text: 'Работа в городах',
    icon: Briefcase,
    soft: 'bg-blue-50 text-blue-600',
    countKey: 'jobs',
  },
]

type HomeFeed = {
  key: string
  to: string
  title: string
  subtitle: string
  load: (city: string, limit: number) => Promise<FeedEntry[]>
}

const HOME_FEEDS: HomeFeed[] = [
  {
    key: 'sale',
    to: '/sale',
    title: 'Продажа квартир',
    subtitle: 'Вторичка и новостройки от собственников',
    load: (city, limit) =>
      fetchApartments(city, { ...emptyFilters, deal: 'sale' }, 1, limit).then((data) =>
        data.items.map((item): FeedEntry => ({ kind: 'apartment', item })),
      ),
  },
  {
    key: 'long',
    to: '/long-term',
    title: 'Аренда квартир',
    subtitle: 'Квартиры на длительный срок',
    load: (city, limit) =>
      fetchApartments(city, { ...emptyFilters, deal: 'rent_long' }, 1, limit).then((data) =>
        data.items.map((item): FeedEntry => ({ kind: 'apartment', item })),
      ),
  },
  {
    key: 'daily',
    to: '/daily',
    title: 'Квартиры на сутки',
    subtitle: 'Посуточная аренда',
    load: (city, limit) =>
      fetchApartments(city, { ...emptyFilters, deal: 'rent_daily', property: 'apartment' }, 1, limit).then(
        (data) => data.items.map((item): FeedEntry => ({ kind: 'apartment', item })),
      ),
  },
  {
    key: 'houses',
    to: '/houses',
    title: 'Дома на сутки',
    subtitle: 'Коттеджи, усадьбы и дачи',
    load: (city, limit) =>
      fetchApartments(city, { ...emptyFilters, property: 'house' }, 1, limit).then((data) =>
        data.items.map((item): FeedEntry => ({ kind: 'apartment', item })),
      ),
  },
  {
    key: 'masters',
    to: '/masters',
    title: 'Мастера',
    subtitle: 'Ремонт, сантехника, электрика',
    load: (city, limit) =>
      fetchServices('repair', city, emptyFilters, 1, limit).then((data) =>
        data.items.map((item): FeedEntry => ({ kind: 'service', item })),
      ),
  },
  {
    key: 'services',
    to: '/services',
    title: 'Услуги',
    subtitle: 'Авто, красота, грузоперевозки',
    load: (city, limit) =>
      fetchServices('other', city, emptyFilters, 1, limit).then((data) =>
        data.items.map((item): FeedEntry => ({ kind: 'service', item })),
      ),
  },
  {
    key: 'jobs',
    to: '/services/vacancies',
    title: 'Вакансии',
    subtitle: 'Работа в городах Беларуси',
    load: (city, limit) =>
      fetchServices('other', city, emptyFilters, 1, limit, true).then((data) =>
        data.items.map((item): FeedEntry => ({ kind: 'service', item })),
      ),
  },
]

function entryHref(entry: FeedEntry): string {
  if (entry.kind === 'apartment') return `/listing/apartment/${entry.item.id}`
  if (entry.kind === 'service') return `/listing/service/${entry.item.id}`
  return '/deals'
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

export function HomePage() {
  const navigate = useNavigate()
  const { city, setCity } = useCity()
  const [query, setQuery] = useState('')
  const [feeds, setFeeds] = useState<Record<string, { entries: FeedEntry[]; fallback: boolean }>>({})
  const [ticker, setTicker] = useState<FeedEntry[]>([])
  const [counts, setCounts] = useState<ListingCounts | null>(null)
  const [siteStats, setSiteStats] = useState<SiteStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const { settings } = useSiteSettings()
  const homeLimit = Math.min(Math.max(settings?.home_limit ?? 9, 3), 24)

  useEffect(() => {
    let active = true
    setLoading(true)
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
    void Promise.all(
      HOME_FEEDS.map(async (feed) => {
        try {
          const own = await feed.load(city, homeLimit)
          if (own.length === 0 && city !== ALL_CITIES) {
            const everywhere = await feed.load(ALL_CITIES, homeLimit)
            return [feed.key, { entries: everywhere, fallback: everywhere.length > 0 }] as const
          }
          return [feed.key, { entries: own, fallback: false }] as const
        } catch {
          return [feed.key, { entries: [] as FeedEntry[], fallback: false }] as const
        }
      }),
    ).then((pairs) => {
      if (!active) return
      setFeeds(Object.fromEntries(pairs))
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [city, homeLimit])

  useEffect(() => {
    let active = true
    void fetchLatestEntries(city, 18)
      .then((items) => {
        if (active) setTicker(items)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [city])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const q = query.trim()
    navigate(q ? `/apartments?q=${encodeURIComponent(q)}` : '/apartments')
  }

  type FlatEntry = Extract<FeedEntry, { kind: 'apartment' }>
  type ServiceEntry = Extract<FeedEntry, { kind: 'service' }>
  const firstFlat = (entries?: FeedEntry[]): FlatEntry | undefined =>
    entries?.find((entry): entry is FlatEntry => entry.kind === 'apartment')
  const firstService = (entries?: FeedEntry[]): ServiceEntry | undefined =>
    entries?.find((entry): entry is ServiceEntry => entry.kind === 'service')

  const heroFlat =
    firstFlat(feeds.sale?.entries) ?? firstFlat(feeds.long?.entries) ?? firstFlat(feeds.daily?.entries)
  const heroMaster = firstService(feeds.masters?.entries)
  const totalListings = siteStats?.total ?? 0
  const newToday = siteStats?.newDay ?? 0
  const mastersServices = counts ? counts.masters + counts.services : 0

  const hasAny = HOME_FEEDS.some((feed) => (feeds[feed.key]?.entries ?? []).length > 0)

  return (
    <div className="px-4 pt-4 lg:px-6">
      <section className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(125deg,#08183f_0%,#152a86_24%,#2f5cff_52%,#6d3bf0_78%,#3a1c86_100%)] px-4 pb-16 pt-5 text-white shadow-xl shadow-brand-900/30 ring-1 ring-white/10 sm:px-6 lg:px-9 lg:pb-24 lg:pt-8">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(110%_90%_at_6%_-12%,rgba(255,255,255,0.26),transparent_58%)]" />
          <div className="absolute -right-24 top-1/4 h-72 w-72 rounded-full bg-violet-400/25 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-sky-300/20 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-white/40" />
        </div>

        <div className="relative grid gap-7 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:gap-10">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.13em] text-white/85 ring-1 ring-white/20">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" />
              </span>
              LIVE · поток объявлений всей Беларуси
            </span>

            <h1 className="mt-3 text-[30px] font-extrabold leading-[1.05] tracking-tight sm:text-[36px] lg:text-[46px]">
              Всё нужное{' '}
              <span className="bg-[linear-gradient(95deg,#a7f3d0_0%,#7dd3fc_45%,#c4b5fd_100%)] bg-clip-text text-transparent">
                в одном потоке
              </span>
            </h1>

            <p className="mt-3 max-w-[46ch] text-[13px] leading-relaxed text-white/80 lg:text-[15px]">
              Квартиры от собственников, проверенные мастера, услуги и акции города. Живая лента, которая знает,
              что происходит рядом с вами.
            </p>

            <form onSubmit={submit} className="mt-5">
              <div className="hero-search flex items-center gap-2 rounded-2xl bg-white p-1.5 pl-3.5 shadow-lg shadow-brand-950/25 ring-1 ring-white/60 transition focus-within:ring-2 focus-within:ring-white">
                <Search size={18} className="shrink-0 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Квартира, мастер, услуга…"
                  className="min-w-0 flex-1 bg-transparent py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-brand-700 active:scale-[0.98] sm:px-4"
                >
                  <ArrowRight size={16} />
                  <span className="max-[359px]:hidden">Найти</span>
                </button>
              </div>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[11.5px] font-medium text-white/60">Популярное:</span>
              {POPULAR_CITIES.slice(0, 6).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCity(item)}
                  className={
                    item === city
                      ? 'rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-brand-700'
                      : 'rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-white/25'
                  }
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] font-medium text-white/75">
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
                <div className="flex items-center justify-between px-1.5 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/70">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
                    avizo flow · лента города
                  </span>
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-[11px]">
                    ♥
                  </span>
                </div>

                {heroFlat ? (
                  <Link to={`/listing/apartment/${heroFlat.item.id}`} className="hero-preview block overflow-hidden rounded-[20px] bg-white shadow-xl">
                    <div className="relative aspect-[4/3] bg-slate-100">
                      <SafeImage
                        src={heroFlat.item.photos?.[0] ?? null}
                        source={heroFlat.item.source}
                        alt={heroFlat.item.title}
                        variant="thumb"
                        sizes="330px"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-3">
                      <div className="text-[17px] font-extrabold leading-none text-slate-900">
                        {formatPrice(heroFlat.item.price, unitLabel(heroFlat.item.price_unit))}
                      </div>
                      <div className="mt-1 line-clamp-2 text-[12.5px] font-semibold leading-snug text-slate-700">
                        {heroFlat.item.title}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {heroFlat.item.is_owner && (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            Собственник
                          </span>
                        )}
                        {heroFlat.item.rooms ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {heroFlat.item.rooms} комн.
                          </span>
                        ) : null}
                        {heroFlat.item.area ? (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {Math.round(heroFlat.item.area)} м²
                          </span>
                        ) : null}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {heroFlat.item.city}
                        </span>
                      </div>
                    </div>
                  </Link>
                ) : (
                  <div className="rounded-[20px] bg-white/90 px-4 py-10 text-center text-[12px] font-semibold text-slate-500">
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
                    <span className="block text-[11.5px] font-bold leading-tight text-slate-900">Проверенный мастер</span>
                    <span className="block max-w-[148px] truncate text-[10.5px] leading-tight text-slate-500">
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
                  <span className="block text-[11.5px] font-bold leading-tight text-slate-900">Без комиссии</span>
                  <span className="block text-[10.5px] leading-tight text-slate-500">напрямую от собственников</span>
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
              <span className="block truncate text-[15px] font-extrabold leading-none text-slate-900 lg:text-[18px]">
                {value}
              </span>
              <span className="mt-1 block text-[10.5px] font-medium leading-tight text-slate-500 lg:text-[11.5px]">
                {label}
              </span>
            </span>
          </div>
        ))}
      </div>

      {ticker.length > 0 && (
        <div className="ticker mt-6 rounded-[22px] bg-white/90 p-2 shadow-card ring-1 ring-slate-900/5 lg:flex lg:items-center lg:gap-2 lg:rounded-full lg:py-2 lg:pl-2 lg:pr-3">
          <span className="inline-flex shrink-0 items-center rounded-full bg-[linear-gradient(100deg,#4f46e5_0%,#7c3aed_55%,#a855f7_100%)] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white shadow-sm">
            Сейчас в городе
          </span>
          <div className="ticker-fade relative mt-2 min-w-0 overflow-hidden lg:mt-0 lg:flex-1">
            <div className="ticker-track flex w-max items-center">
              {[...ticker, ...ticker].map((entry, index) => (
                <Link
                  key={`${entry.item.id}-${index}`}
                  to={entryHref(entry)}
                  className="flex shrink-0 items-center whitespace-nowrap text-[12px] font-medium text-slate-600 transition hover:text-brand-700"
                >
                  <span>{tickerText(entry)}</span>
                  <span className="mx-4 h-1 w-1 shrink-0 rounded-full bg-slate-300" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <h2 className="text-[19px] font-extrabold tracking-tight text-slate-900 lg:text-[22px]">Выберите раздел</h2>
          <span className="text-[11.5px] text-slate-500 lg:text-[12.5px]">8 направлений · обновляется каждый час</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-1 gap-y-3 rounded-[26px] bg-white/90 p-3 shadow-card ring-1 ring-slate-900/5 sm:grid-cols-4 lg:grid-cols-8 lg:gap-y-2 lg:p-4">
          {SECTIONS.map(({ to, title, icon: Icon, soft, countKey }) => (
            <Link
              key={to}
              to={to}
              className="group flex flex-col items-center gap-2 rounded-2xl px-1 py-2 text-center transition hover:bg-brand-50/70"
            >
              <span
                className={`section-chip grid h-11 w-11 place-items-center rounded-2xl ${soft} transition group-hover:-translate-y-0.5`}
              >
                <Icon size={19} strokeWidth={2.1} />
              </span>
              <span className="text-[12px] font-bold leading-tight text-slate-800">{title}</span>
              {countKey && counts ? (
                <span className="text-[10.5px] font-medium text-slate-500">{counts[countKey]} объявл.</span>
              ) : null}
            </Link>
          ))}
        </div>
      </div>

      {loading && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-[104px] animate-pulse rounded-2xl bg-slate-100/80 lg:h-[166px]" />
          ))}
        </div>
      )}

      {!hasAny && !loading && (
        <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-card ring-1 ring-slate-900/5">
          <p className="text-[14px] font-semibold text-slate-800">Пока нет объявлений</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[12.5px] leading-relaxed text-slate-500">
            Станьте первым: разместите квартиру, услугу или акцию - публикация занимает пару минут и ничего не стоит.
          </p>
          <button type="button" onClick={() => navigate('/new')} className="btn-primary mx-auto mt-4 px-5">
            <Plus size={16} />
            Разместить объявление
          </button>
        </div>
      )}

      {HOME_FEEDS.map((feed) => {
        const { entries, fallback } = feeds[feed.key] ?? { entries: [], fallback: false }
        return (
          <section key={feed.key} className="mt-7">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-[19px] font-extrabold tracking-tight text-slate-900">{feed.title}</h2>
                <p className="mt-0.5 text-[12px] text-slate-500">
                  {feed.subtitle} ·{' '}
                  {fallback ? `в городе ${city} пока нет, показываем по всей Беларуси` : city === ALL_CITIES ? 'вся Беларусь' : city}
                </p>
              </div>
              <Link
                to={feed.to}
                className="flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-brand-600"
              >
                Смотреть все
                <ArrowRight size={14} />
              </Link>
            </div>
            {loading && entries.length === 0 ? (
              // Пока данные едут, показываем заглушки, а не «объявлений нет»: иначе
              // после перезагрузки на секунду кажется, что сайт пустой.
              <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((key) => (
                  <div key={key} className="h-[104px] animate-pulse rounded-2xl bg-slate-100/80 lg:h-[166px]" />
                ))}
              </div>
            ) : entries.length > 0 ? (
              <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                {entries.map((entry) => (
                  <CompactEntryCard key={`${entry.kind}-${entry.item.id}`} entry={entry} />
                ))}
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-5 text-center">
                <p className="text-[13px] font-semibold text-slate-700">
                  {city === ALL_CITIES ? 'Пока нет объявлений' : `В городе ${city} пока нет объявлений`}
                </p>
                <p className="mx-auto mt-1 max-w-[44ch] text-[12px] leading-relaxed text-slate-500">
                  Разместите первым, это бесплатно. Или посмотрите, что есть в других городах.
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {city !== ALL_CITIES && (
                    <button
                      type="button"
                      onClick={() => setCity(ALL_CITIES)}
                      className="rounded-xl bg-slate-100 px-3.5 py-2 text-[12.5px] font-semibold text-slate-700 transition hover:bg-slate-200"
                    >
                      Показать по всей Беларуси
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/new')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-[12.5px] font-semibold text-white transition hover:bg-brand-700"
                  >
                    <Plus size={14} />
                    Разместить
                  </button>
                </div>
              </div>
            )}
          </section>
        )
      })}

      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('ru-RU').format(value)
}
