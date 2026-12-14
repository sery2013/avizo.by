import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Briefcase, Building2, Heart, MapPin, Percent, Plus, Search, Star, Wrench } from 'lucide-react'
import type { FeedEntry } from '../../lib/types'
import { ALL_CITIES, POPULAR_CITIES } from '../../lib/constants'
import { fetchLatestEntries } from '../../lib/queries'
import { useCity } from '../../hooks/useCity'
import { useBookmarks } from '../../hooks/useBookmarks'
import { usePriceDrop } from '../../lib/priceHistory'
import { cn } from '../../lib/utils'
import { Header } from '../../components/Header'
import { cardInfo, listingHref, useDemoSurface } from './shared'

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

function CompactCard({ entry }: { entry: FeedEntry }) {
  const card = cardInfo(entry)
  const drop = usePriceDrop(card.kind === 'deal' ? null : card.kind, card.id)
  const { isSaved, toggle } = useBookmarks()
  const saved = isSaved(card.kind, card.id)

  return (
    <article className="relative flex gap-3 rounded-xl bg-[#FFFFFF] p-2.5 shadow-card ring-1 ring-slate-900/5 transition hover:ring-brand-200 active:scale-[.995]">
      <Link to={listingHref(card)} className="relative shrink-0 overflow-hidden rounded-lg bg-slate-100">
        {card.photo ? (
          <img src={card.photo} alt={card.title} loading="lazy" className="h-[96px] w-[96px] object-cover" />
        ) : (
          <div className="h-[96px] w-[96px] bg-gradient-to-br from-slate-100 to-brand-50" />
        )}
        {card.tag && (
          <span className="absolute left-1 top-1 max-w-[88px] truncate rounded bg-[#FFFFFF]/90 px-1 py-0.5 text-[8.5px] font-bold uppercase tracking-tight text-brand-700">
            {card.tag}
          </span>
        )}
      </Link>

      <div className="min-w-0 flex-1 pr-7">
        <div className="flex items-baseline gap-2">
          <p className="text-[16.5px] font-extrabold leading-none tracking-tight text-slate-900">{card.price}</p>
          {drop && (
            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
              −{drop.diff}
            </span>
          )}
        </div>
        <Link to={listingHref(card)} className="mt-1 block line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900">
          {card.title}
        </Link>
        <p className="mt-0.5 truncate text-[11px] text-slate-500">{card.meta.join(' · ')}</p>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
          <MapPin size={11} className="shrink-0 text-slate-400" />
          <span className="truncate">{card.city}</span>
          <span className="shrink-0 text-slate-400">· {card.created}</span>
          {card.rating !== null && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-semibold text-slate-700">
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
          'absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full transition active:scale-90',
          saved ? 'bg-rose-50 text-rose-500' : 'bg-slate-50 text-slate-500',
        )}
      >
        <Heart size={14} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </article>
  )
}

export function DemoFour() {
  useDemoSurface(4)
  const navigate = useNavigate()
  const { city, setCity } = useCity()
  const [query, setQuery] = useState('')
  const [latest, setLatest] = useState<FeedEntry[]>([])

  useEffect(() => {
    let active = true
    void fetchLatestEntries(city, 15)
      .then((entries) => {
        if (active) setLatest(entries)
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
                  className="w-full rounded-xl border-0 bg-[#FFFFFF] py-3 pl-10 pr-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/60"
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
                      ? 'rounded-full bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-semibold text-brand-700'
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
              className="group flex flex-col gap-2.5 rounded-2xl bg-[#FFFFFF] p-4 shadow-card ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg"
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
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {latest.map((entry) => (
              <CompactCard key={`${entry.kind}-${entry.item.id}`} entry={entry} />
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-2xl bg-[#FFFFFF] p-6 text-center shadow-card ring-1 ring-slate-900/5">
            <p className="text-[14px] font-semibold text-slate-800">Пока нет объявлений</p>
            <p className="mx-auto mt-1 max-w-[46ch] text-[12.5px] leading-relaxed text-slate-500">
              Станьте первым: разместите квартиру, услугу или акцию — публикация занимает пару минут и ничего не стоит.
            </p>
            <button type="button" onClick={() => navigate('/new')} className="btn-primary mx-auto mt-4 px-5">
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
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#FFFFFF] px-4 py-2.5 text-[13px] font-semibold text-slate-900 transition hover:bg-slate-100"
          >
            <Plus size={16} />
            Разместить объявление
          </button>
        </section>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-500">
          <span>Демо: главная как сейчас, карточки — компактные, как в варианте 3.</span>
          <div className="flex items-center gap-2">
            <Link to="/demo-3" className="rounded-full bg-brand-600 px-3 py-1.5 font-semibold text-white">
              Вариант 3 →
            </Link>
            <Link to="/" className="underline">
              Обычная версия
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
