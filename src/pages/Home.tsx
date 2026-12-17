import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Briefcase, Building2, CalendarDays, Home as HomeIcon, KeyRound, Percent, Plus, Search, Wrench } from 'lucide-react'
import { emptyFilters, type FeedEntry } from '../lib/types'
import { ALL_CITIES, POPULAR_CITIES } from '../lib/constants'
import { plural } from '../lib/utils'
import {
  fetchApartments,
  fetchListingCounts,
  fetchServices,
  fetchSiteStats,
  type ListingCounts,
  type SiteStats,
} from '../lib/queries'
import { useCity } from '../hooks/useCity'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { CompactEntryCard } from '../components/CompactEntryCard'
import { AuthSheet } from '../components/AuthSheet'

const SECTIONS: Array<{
  to: string
  title: string
  text: string
  icon: typeof Building2
  tone: string
  countKey: keyof ListingCounts | null
}> = [
  {
    to: '/sale',
    title: 'Продажа квартир',
    text: 'Вторичка и новостройки',
    icon: Building2,
    tone: 'from-brand-600 to-indigo-600',
    countKey: 'sale',
  },
  {
    to: '/daily',
    title: 'Квартиры на сутки',
    text: 'Посуточная аренда',
    icon: CalendarDays,
    tone: 'from-sky-500 to-blue-600',
    countKey: 'daily',
  },
  {
    to: '/long-term',
    title: 'Долгосрочная аренда',
    text: 'Квартиры на срок',
    icon: KeyRound,
    tone: 'from-violet-500 to-purple-600',
    countKey: 'long',
  },
  {
    to: '/houses',
    title: 'Дома на сутки',
    text: 'Коттеджи и усадьбы',
    icon: HomeIcon,
    tone: 'from-emerald-500 to-teal-600',
    countKey: 'houses',
  },
  {
    to: '/masters',
    title: 'Мастера',
    text: 'Ремонт, сантехника',
    icon: Wrench,
    tone: 'from-teal-500 to-emerald-600',
    countKey: 'masters',
  },
  {
    to: '/services',
    title: 'Услуги',
    text: 'Авто, красота, груз',
    icon: Briefcase,
    tone: 'from-amber-500 to-orange-600',
    countKey: 'services',
  },
  {
    to: '/deals',
    title: 'Акции',
    text: 'Скидки города',
    icon: Percent,
    tone: 'from-rose-500 to-pink-600',
    countKey: 'deals',
  },
  {
    to: '/services/vacancies',
    title: 'Вакансии',
    text: 'Работа в городах',
    icon: Briefcase,
    tone: 'from-indigo-500 to-blue-700',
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

export function HomePage() {
  const navigate = useNavigate()
  const { city, setCity } = useCity()
  const [query, setQuery] = useState('')
  const [feeds, setFeeds] = useState<Record<string, { entries: FeedEntry[]; fallback: boolean }>>({})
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

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const q = query.trim()
    navigate(q ? `/apartments?q=${encodeURIComponent(q)}` : '/apartments')
  }

  const hasAny = HOME_FEEDS.some((feed) => (feeds[feed.key]?.entries ?? []).length > 0)

  return (
    <div className="px-4 pt-4 lg:px-6">
      <section className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(128deg,#062a63_0%,#12379b_28%,#2563eb_50%,#1a43b4_70%,#061c46_100%)] px-5 py-7 text-white shadow-xl shadow-brand-900/30 ring-1 ring-white/10 lg:px-9 lg:py-10">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(120%_100%_at_8%_-20%,rgba(255,255,255,0.32),transparent_55%)]" />
          <div className="absolute -top-1/2 left-[50%] h-[210%] w-[38%] rotate-[20deg] bg-gradient-to-b from-white/30 via-white/[0.05] to-transparent opacity-80 blur-[3px]" />
          <div className="absolute -top-1/2 left-[46%] h-[210%] w-px rotate-[20deg] bg-white/25 blur-[1px]" />
          <div className="absolute -bottom-32 -left-20 h-64 w-64 rounded-full bg-brand-400/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-white/35" />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-white/[0.14] to-transparent" />
        </div>
        <div className="relative max-w-[720px]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">
            {city === ALL_CITIES ? 'Вся Беларусь' : city}
          </p>
          <h1 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight lg:text-[34px]">
            Жильё, мастера и услуги в вашем городе
          </h1>
          <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-white/80 lg:text-[14.5px]">
            Avizo BY собирает объявления со всей Беларуси: квартиры от собственников, проверенных мастеров,
            бытовые услуги и скидки рядом с домом. Публикация бесплатна.
          </p>

          <form onSubmit={submit} className="mt-5 flex flex-col gap-2 sm:flex-row">
            <label className="relative flex-1">
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Квартира, мастер, услуга…"
                className="w-full rounded-xl border-0 bg-white py-3 pl-10 pr-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/60"
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-5 py-3 text-[14px] font-semibold text-white shadow-lg shadow-brand-900/25 ring-1 ring-white/25 transition hover:bg-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              Найти
            </button>
          </form>

          {siteStats && siteStats.total > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12px]">
              <span className="rounded-full bg-white/15 px-2.5 py-1 font-semibold text-white">
                {formatNumber(siteStats.total)} {plural(siteStats.total, 'объявление', 'объявления', 'объявлений')}
              </span>
              {siteStats.newDay > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-300/20 px-2.5 py-1 font-semibold text-emerald-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />+{formatNumber(siteStats.newDay)} за сутки
                </span>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {POPULAR_CITIES.slice(0, 8).map((item) => (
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
        </div>
      </section>

      <div className="mt-5">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-[19px] font-extrabold tracking-tight text-slate-900">Что ищете?</h2>
          <span className="text-[12px] text-slate-500">Разделы сайта</span>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {SECTIONS.map(({ to, title, text, icon: Icon, tone, countKey }) => (
            <Link
              key={to}
              to={to}
              className="group flex flex-col gap-2 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg lg:gap-2.5 lg:p-[18px]"
            >
              <span className="flex items-center justify-between">
                <span className={`grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br ${tone} text-white lg:h-12 lg:w-12`}>
                  <Icon size={17} className="lg:h-5 lg:w-5" />
                </span>
                {countKey && counts && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 lg:text-[12.5px]">
                    {counts[countKey]}
                  </span>
                )}
              </span>
              <span className="text-[13.5px] font-bold leading-tight text-slate-900 lg:text-[16.5px]">{title}</span>
              <span className="text-[11px] leading-snug text-slate-500 lg:text-[13px]">{text}</span>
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
