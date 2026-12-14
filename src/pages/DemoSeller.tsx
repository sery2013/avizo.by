import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BadgeCheck,
  BellRing,
  Check,
  ChevronRight,
  Clock,
  Flag,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react'
import { emptyFilters, type FeedEntry } from '../lib/types'
import { ALL_CITIES } from '../lib/constants'
import { fetchApartments } from '../lib/queries'
import { CompactEntryCard } from '../components/CompactEntryCard'
import { DemoVerifySheet } from '../components/DemoVerifySheet'
import { RatingStars } from '../components/ui/RatingStars'
import { useToast } from '../hooks/useToast'
import { cn, plural } from '../lib/utils'

const SELLER = {
  name: 'Андрей С.',
  initials: 'АС',
  city: 'Минск',
  since: 'март 2026',
  rating: 4.8,
  reviews: 12,
  listings: 7,
  reply: '15 минут',
}

const REVIEWS = [
  {
    name: 'Ирина К.',
    initials: 'ИК',
    rating: 5,
    date: '28 ноября',
    text: 'Смотрели квартиру на Немиге. Андрей показал всё честно, без сюрпризов, помог с документами для договора. Заселились через два дня.',
    reply: 'Спасибо, Ирина! Рад, что всё прошло спокойно.',
  },
  {
    name: 'Дмитрий П.',
    initials: 'ДП',
    rating: 5,
    date: '15 октября',
    text: 'Отвечал быстро, приехал на просмотр в тот же вечер. Квартира соответствует фото один в один.',
    reply: null,
  },
  {
    name: 'Ольга М.',
    initials: 'ОМ',
    rating: 4,
    date: '2 сентября',
    text: 'Хорошая квартира, немного шумно от дороги. Хозяин пошёл навстречу по срокам заезда.',
    reply: 'Спасибо за отзыв! По окнам уже поставили дополнительную шумоизоляцию.',
  },
]

const CHECKS = [
  {
    title: 'Телефон подтверждён через Telegram',
    text: 'Номер привязан к аккаунту 12 декабря 2026',
    icon: BadgeCheck,
    tone: 'text-emerald-600 bg-emerald-50 ring-emerald-100',
  },
  {
    title: 'Telegram привязан',
    text: 'Сообщения из объявлений приходят в Telegram',
    icon: Send,
    tone: 'text-sky-600 bg-sky-50 ring-sky-100',
  },
  {
    title: 'Все объявления прошли модерацию',
    text: '7 из 7 проверены, нарушений нет',
    icon: ShieldCheck,
    tone: 'text-brand-600 bg-brand-50 ring-brand-100',
  },
  {
    title: 'Жалоб нет',
    text: 'За всё время ни одной жалобы от покупателей',
    icon: Flag,
    tone: 'text-slate-600 bg-slate-50 ring-slate-200',
  },
]

const TABS = ['Объявления', 'Отзывы', 'Проверки'] as const

export function DemoSellerPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Объявления')
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [verifyOpen, setVerifyOpen] = useState(false)
  const { show } = useToast()

  useEffect(() => {
    let alive = true
    fetchApartments(ALL_CITIES, { ...emptyFilters, deal: 'sale' }, 1, 6)
      .then((data) => {
        if (alive) {
          setEntries(data.items.map((item): FeedEntry => ({ kind: 'apartment', item })))
        }
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="px-4 pb-10 pt-4 lg:px-6">
      <div className="mx-auto max-w-[760px]">
        <div className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-900 ring-1 ring-amber-200">
          <span className="mt-0.5 rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
            Демо
          </span>
          <span>
            Так будет выглядеть публичный профиль продавца. Данные вымышленные, кнопки ничего не отправляют.
            Страницы нет в меню сайта.
          </span>
        </div>

        <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5">
          <div className="flex items-start gap-3">
            <div className="relative shrink-0">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-600 text-[20px] font-bold text-white">
                {SELLER.initials}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-[19px] font-bold text-slate-900">{SELLER.name}</h1>
                <BadgeCheck size={18} className="shrink-0 text-emerald-500" />
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[12px] text-slate-500">
                <MapPin size={12} />
                {SELLER.city}
                <span className="text-slate-300">·</span>
                на Avizo с {SELLER.since}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <RatingStars value={SELLER.rating} showValue size={13} />
                <span className="text-[11.5px] text-slate-400">
                  {SELLER.reviews} {plural(SELLER.reviews, 'отзыв', 'отзыва', 'отзывов')}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
              <BadgeCheck size={12} />
              Номер подтверждён
            </span>
            <span className="rounded-full bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-100">
              Собственник
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
              <Clock size={12} />
              Отвечает за {SELLER.reply}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50 py-2.5 text-center">
            <div>
              <div className="text-[16px] font-bold text-slate-900">{SELLER.listings}</div>
              <div className="text-[10.5px] text-slate-500">объявлений</div>
            </div>
            <div>
              <div className="text-[16px] font-bold text-slate-900">{SELLER.reviews}</div>
              <div className="text-[10.5px] text-slate-500">отзывов</div>
            </div>
            <div>
              <div className="text-[16px] font-bold text-slate-900">{SELLER.rating}</div>
              <div className="text-[10.5px] text-slate-500">рейтинг</div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => show('В демо сообщения не отправляются', 'info')}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2.5 text-[13px] font-semibold text-white"
            >
              <MessageSquare size={15} />
              Написать
            </button>
            <button
              type="button"
              onClick={() => show('В демо телефон скрыт', 'info')}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-[13px] font-semibold text-slate-700"
            >
              <Phone size={15} />
              Показать телефон
            </button>
          </div>
        </section>

        <div className="mt-4 flex gap-1 rounded-xl bg-slate-100 p-1">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={cn(
                'flex-1 rounded-lg px-2 py-2 text-[12.5px] font-semibold transition',
                tab === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500',
              )}
            >
              {item}
            </button>
          ))}
        </div>

        {tab === 'Объявления' && (
          <div className="mt-3 space-y-2.5">
            {entries.length === 0 ? (
              <div className="rounded-2xl bg-white p-6 text-center text-[12.5px] text-slate-400 ring-1 ring-slate-900/5">
                Загружаем объявления для примера...
              </div>
            ) : (
              entries.map((entry) => <CompactEntryCard key={entry.item.id} entry={entry} />)
            )}
            <div className="rounded-xl bg-white px-3.5 py-2.5 text-center text-[11.5px] text-slate-400 ring-1 ring-slate-900/5">
              Показаны реальные объявления сайта только для наглядности
            </div>
          </div>
        )}

        {tab === 'Отзывы' && (
          <div className="mt-3 space-y-2.5">
            {REVIEWS.map((review) => (
              <article key={review.name} className="rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-[11.5px] font-bold text-slate-600">
                    {review.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-slate-900">{review.name}</div>
                    <div className="text-[11px] text-slate-400">{review.date}</div>
                  </div>
                  <RatingStars value={review.rating} size={12} />
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-slate-700">{review.text}</p>
                {review.reply && (
                  <div className="mt-2.5 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-600">
                    <span className="font-semibold text-slate-700">Ответ продавца: </span>
                    {review.reply}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        {tab === 'Проверки' && (
          <div className="mt-3 space-y-2">
            {CHECKS.map((check) => {
              const Icon = check.icon
              return (
                <div
                  key={check.title}
                  className="flex items-start gap-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5"
                >
                  <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1', check.tone)}>
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 text-[13px] font-semibold text-slate-900">
                      {check.title}
                      <Check size={13} className="text-emerald-500" />
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-slate-500">{check.text}</div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <section className="mt-4 rounded-2xl bg-gradient-to-br from-brand-50 via-white to-indigo-50 p-4 shadow-card ring-1 ring-brand-100">
          <div className="flex items-start gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand-600 ring-1 ring-brand-100">
              <BellRing size={17} />
            </span>
            <div>
              <h2 className="text-[14px] font-bold text-slate-900">Вы продавец? Подтвердите номер</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-600">
                Без SMS и звонков: код приходит в Telegram. После проверки появляется зелёная галочка.
              </p>
              <p className="mt-1.5 text-[11.5px] font-medium text-brand-800">
                1. Введите номер · 2. Код в Telegram · 3. Введите 4 цифры
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVerifyOpen(true)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm shadow-brand-600/20 transition active:scale-[.99]"
          >
            Посмотреть, как это работает
            <ChevronRight size={15} />
          </button>
        </section>

        <div className="mt-4 flex items-center justify-between text-[11.5px] text-slate-400">
          <Link to="/" className="font-medium text-brand-700">
            На главную
          </Link>
          <span className="inline-flex items-center gap-1">
            <Star size={11} />
            Демо-страница, не входит в сайт
          </span>
        </div>
      </div>

      <DemoVerifySheet open={verifyOpen} onClose={() => setVerifyOpen(false)} />
    </div>
  )
}
