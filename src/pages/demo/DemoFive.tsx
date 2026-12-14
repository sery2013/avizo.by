import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Briefcase, Building2, Percent, Plus, Search, Wrench } from 'lucide-react'
import type { FeedEntry } from '../../lib/types'
import { ALL_CITIES, POPULAR_CITIES } from '../../lib/constants'
import { fetchLatestEntries } from '../../lib/queries'
import { useCity } from '../../hooks/useCity'
import { useSiteSettings } from '../../hooks/useSiteSettings'
import { EntryCard } from '../../components/ListingCards'
import { Header } from '../../components/Header'

const SECTIONS = [
  {
    to: '/apartments',
    title: 'Квартиры',
    text: 'Долгосрочная аренда от собственников',
    icon: Building2,
    tone: 'from-brand-600 to-indigo-600',
  },
  {
    to: '/masters',
    title: 'Мастера',
    text: 'Ремонт, сантехника, электрика',
    icon: Wrench,
    tone: 'from-emerald-500 to-teal-600',
  },
  {
    to: '/services',
    title: 'Услуги',
    text: 'Авто, красота, грузоперевозки',
    icon: Briefcase,
    tone: 'from-amber-500 to-orange-600',
  },
  {
    to: '/deals',
    title: 'Акции',
    text: 'Скидки и предложения города',
    icon: Percent,
    tone: 'from-rose-500 to-pink-600',
  },
]

function useOldHomeSurface() {
  useEffect(() => {
    const html = document.documentElement
    html.classList.add('demo-surface-5')
    return () => html.classList.remove('demo-surface-5')
  }, [])
}

export function DemoFive() {
  useOldHomeSurface()
  const navigate = useNavigate()
  const { city, setCity } = useCity()
  const [query, setQuery] = useState('')
  const [latest, setLatest] = useState<FeedEntry[]>([])
  const { settings } = useSiteSettings()
  const homeLimit = Math.min(Math.max(settings?.home_limit ?? 9, 3), 24)

  useEffect(() => {
    let active = true
    void fetchLatestEntries(city, homeLimit)
      .then((entries) => {
        if (active) setLatest(entries)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [city, homeLimit])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const q = query.trim()
    navigate(q ? `/apartments?q=${encodeURIComponent(q)}` : '/apartments')
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <div className="border-b border-slate-200/70 bg-[#F8FAFC]/95 backdrop-blur">
        <Header onOpenCity={() => undefined} />
      </div>

      <div className="px-4 pb-16 pt-4 lg:px-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-600 to-indigo-700 px-5 py-7 text-white shadow-lg shadow-brand-600/20 lg:px-9 lg:py-10">
        <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10" />
        <div className="absolute -bottom-20 -left-10 h-52 w-52 rounded-full bg-white/10" />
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
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900/90 px-5 py-3 text-[14px] font-semibold text-white transition hover:bg-slate-900"
            >
              Найти
            </button>
          </form>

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

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SECTIONS.map(({ to, title, text, icon: Icon, tone }) => (
          <Link
            key={to}
            to={to}
            className="group flex flex-col gap-2.5 rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${tone} text-white`}>
              <Icon size={19} />
            </span>
            <span className="text-[14.5px] font-bold text-slate-900">{title}</span>
            <span className="text-[11.5px] leading-snug text-slate-500">{text}</span>
          </Link>
        ))}
      </div>

      <div className="mt-6 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold tracking-tight text-slate-900">Свежие объявления</h2>
          <p className="mt-0.5 text-[12px] text-slate-500">
            {city === ALL_CITIES ? 'Со всей Беларуси' : city} · обновляется автоматически
          </p>
        </div>
        <Link to="/apartments" className="flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-brand-600">
          Все объявления
          <ArrowRight size={14} />
        </Link>
      </div>

      {latest.length ? (
        <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {latest.map((entry) => (
            <EntryCard
              key={`${entry.kind}-${entry.item.id}`}
              entry={entry}
              onOpen={() => navigate(`/listing/${entry.kind}/${entry.item.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="mt-3 rounded-2xl bg-white p-6 text-center shadow-card ring-1 ring-slate-900/5">
          <p className="text-[14px] font-semibold text-slate-800">Пока нет объявлений</p>
          <p className="mx-auto mt-1 max-w-[46ch] text-[12.5px] leading-relaxed text-slate-500">
            Станьте первым: разместите квартиру, услугу или акцию — публикация занимает пару минут и ничего не стоит.
          </p>
          <button
            type="button"
            onClick={() => navigate('/new')}
            className="btn-primary mx-auto mt-4 px-5"
          >
            <Plus size={16} />
            Разместить объявление
          </button>
        </div>
      )}

      <section className="mt-6 flex flex-col items-start gap-3 rounded-2xl bg-slate-900 px-5 py-5 text-white sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[15px] font-bold">Есть что предложить?</p>
          <p className="mt-0.5 text-[12.5px] text-white/70">
            Квартира, услуга, мастер или акция — разместите бесплатно и без модерации.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/new')}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-semibold text-slate-900 transition hover:bg-slate-100"
        >
          <Plus size={16} />
          Разместить объявление
        </button>
      </section>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-500">
          <span>Старая главная: крупные карточки. Оставлена как запасной вариант.</span>
          <Link to="/demo-4" className="rounded-full bg-brand-600 px-3 py-1.5 font-semibold text-white">
            Новая главная →
          </Link>
        </div>
      </div>
    </div>
  )
}
