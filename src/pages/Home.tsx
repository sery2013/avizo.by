import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Briefcase, Building2, CalendarDays, Home as HomeIcon, KeyRound, Percent, Plus, Wrench } from 'lucide-react'
import { emptyFilters, type FeedEntry } from '../lib/types'
import { ALL_CITIES } from '../lib/constants'
import {
  fetchApartments,
  fetchListingCounts,
  fetchServices,
  type ListingCounts,
} from '../lib/queries'
import { useCity } from '../hooks/useCity'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { CompactEntryCard } from '../components/CompactEntryCard'
import { HomeHero } from '../components/HomeHero'
import { RecentViews } from '../components/RecentViews'
import { LatestFeed } from '../components/LatestFeed'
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

export function HomePage() {
  const rowsView = import.meta.env.VITE_FEED_LAYOUT !== 'cards'
  const navigate = useNavigate()
  const { city, setCity } = useCity()
  const [feeds, setFeeds] = useState<Record<string, { entries: FeedEntry[]; fallback: boolean }>>({})
  const [counts, setCounts] = useState<ListingCounts | null>(null)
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

  const hasAny = HOME_FEEDS.some((feed) => (feeds[feed.key]?.entries ?? []).length > 0)

  if (rowsView) {
    return (
      <div className="px-4 pb-8 pt-4 lg:px-6">
        <HomeHero />
        <RecentViews className="mt-6" />
        <LatestFeed />
      </div>
    )
  }

  return (
    <div className="px-4 pt-4 lg:px-6">
      <HomeHero />
      <RecentViews className="mt-6" />
      <div className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <h2 className="text-[21px] font-extrabold tracking-tight text-slate-900 lg:text-[24px]">Выберите раздел</h2>
          <span className="text-[13.5px] text-slate-500 lg:text-[14.5px]">8 направлений · обновляется каждый час</span>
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
              <span className="text-[14px] font-bold leading-tight text-slate-800">{title}</span>
              {countKey && counts ? (
                <span className="text-[12.5px] font-medium text-slate-500">{counts[countKey]} объявл.</span>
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
          <p className="text-[16px] font-semibold text-slate-800">Пока нет объявлений</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[14.5px] leading-relaxed text-slate-500">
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
                <h2 className="text-[21px] font-extrabold tracking-tight text-slate-900">{feed.title}</h2>
                <p className="mt-0.5 text-[14px] text-slate-500">
                  {feed.subtitle} ·{' '}
                  {fallback ? `в городе ${city} пока нет, показываем по всей Беларуси` : city === ALL_CITIES ? 'вся Беларусь' : city}
                </p>
              </div>
              <Link
                to={feed.to}
                className="flex shrink-0 items-center gap-1 text-[14.5px] font-semibold text-brand-600"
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
                <p className="text-[15px] font-semibold text-slate-700">
                  {city === ALL_CITIES ? 'Пока нет объявлений' : `В городе ${city} пока нет объявлений`}
                </p>
                <p className="mx-auto mt-1 max-w-[44ch] text-[14px] leading-relaxed text-slate-500">
                  Разместите первым, это бесплатно. Или посмотрите, что есть в других городах.
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {city !== ALL_CITIES && (
                    <button
                      type="button"
                      onClick={() => setCity(ALL_CITIES)}
                      className="rounded-xl bg-slate-100 px-3.5 py-2 text-[14.5px] font-semibold text-slate-700 transition hover:bg-slate-200"
                    >
                      Показать по всей Беларуси
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/new')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-[14.5px] font-semibold text-white transition hover:bg-brand-700"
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

