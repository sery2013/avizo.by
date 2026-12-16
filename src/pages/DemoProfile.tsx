import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BadgeCheck,
  Bell,
  Bookmark,
  ChevronRight,
  Diamond,
  Eye,
  Heart,
  HelpCircle,
  ImagePlus,
  LayoutGrid,
  Mail,
  MessageSquare,
  Package,
  Plus,
  Search,
  Settings,
  UserRound,
  X,
} from 'lucide-react'
import { cn } from '../lib/utils'
import { useSeo } from '../lib/seo'

type SectionKey = 'overview' | 'listings' | 'bookmarks' | 'messages' | 'searches' | 'settings'

const SECTIONS: { key: SectionKey; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'overview', label: 'Обзор', icon: LayoutGrid },
  { key: 'listings', label: 'Мои объявления', icon: Package },
  { key: 'bookmarks', label: 'Избранное', icon: Bookmark },
  { key: 'messages', label: 'Сообщения', icon: MessageSquare },
  { key: 'searches', label: 'Сохранённые поиски', icon: Search },
  { key: 'settings', label: 'Настройки', icon: Settings },
]

const STATS = [
  { label: 'Объявлений', value: '0', note: '0 просмотров' },
  { label: 'В избранном', value: '0', note: 'чужие объявления' },
  { label: 'Сообщений', value: '0', note: '0 новых' },
  { label: 'Отзывов', value: '0', note: 'нет оценок' },
]

const STEPS = [
  {
    icon: ImagePlus,
    title: 'Разместите первое объявление',
    text: 'Нужны только фото, заголовок и цена. Размещение бесплатное.',
    action: 'Подать объявление',
  },
  {
    icon: UserRound,
    title: 'Заполните профиль',
    text: 'Имя и фото повышают доверие: людям проще написать вам.',
    action: 'Заполнить',
  },
  {
    icon: Search,
    title: 'Сохраните поиск',
    text: 'Пришлём уведомление, когда появится подходящее объявление.',
    action: 'Сохранить поиск',
  },
  {
    icon: Heart,
    title: 'Добавьте объявление в избранное',
    text: 'Так вы не потеряете то, что понравилось.',
    action: 'Смотреть ленту',
  },
  {
    icon: Mail,
    title: 'Подтвердите почту',
    text: 'Нужно, чтобы восстановить доступ и получать ответы на объявления.',
    action: 'Подтвердить',
  },
]

const MOCK_LISTINGS = [
  { title: 'Продажа 2-комнатной квартиры, Минск', price: '145 000 BYN', meta: '54 м² · 5/9 эт.', views: '12' },
  { title: 'Ремонт квартир под ключ', price: 'от 120 BYN/м²', meta: 'Минск · мастера', views: '38' },
]

const MOCK_BOOKMARKS = [
  { title: 'Аренда 1-комнатной квартиры, Гомель', price: '700 BYN/мес', meta: '38 м² · 3/5 эт.' },
  { title: 'Услуги электрика, выезд сегодня', price: 'от 40 BYN', meta: 'Минск · услуги' },
]

const MOCK_SEARCHES = [
  { title: 'Квартиры до 100 000 BYN', meta: 'Минск · 1-2 комнаты · 24 новых за неделю' },
  { title: 'Мастера по ремонту', meta: 'Гомель · 8 новых за неделю' },
]

export function DemoProfilePage() {
  useSeo({
    title: 'Демо профиля - Avizo BY',
    description: 'Демонстрация нового оформления профиля.',
    path: '/demo/profile',
    noindex: true,
  })
  const [section, setSection] = useState<SectionKey>('overview')
  const [startOpen, setStartOpen] = useState(true)
  const active = SECTIONS.find((item) => item.key === section) ?? SECTIONS[0]

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pt-4 pb-10 lg:px-6">
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-800 ring-1 ring-amber-200">
        <span className="font-semibold">Демо профиля.</span>
        <span>Данные примерные, кнопки не отправляют формы.</span>
        <Link to="/profile" className="ml-auto font-semibold text-amber-900 underline">
          Текущий профиль
        </Link>
      </div>

      <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5 lg:p-5">
        <div className="flex items-center gap-3.5">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[linear-gradient(140deg,#2563eb,#0a2350)] text-[19px] font-bold text-white ring-4 ring-brand-50 lg:h-16 lg:w-16">
            ШС
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[19px] font-extrabold tracking-tight text-slate-900 lg:text-[22px]">
              Шулейко Сергей
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700">
                Новичок
              </span>
              <span className="text-[11.5px] text-slate-500">0 завершённых сделок</span>
            </div>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {STATS.map((stat) => (
            <div key={stat.label} className="rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] text-slate-500">{stat.label}</p>
              <p className="mt-0.5 text-[20px] font-extrabold leading-none text-slate-900">{stat.value}</p>
              <p className="mt-1 text-[11px] text-slate-400">{stat.note}</p>
            </div>
          ))}
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap">
          <Link
            to="/new"
            className="btn btn-primary w-full gap-1.5 px-4 py-2.5 text-[13px] sm:col-span-2 lg:col-span-1 lg:w-auto"
          >
            <Plus size={16} />
            Разместить объявление
          </Link>
          <button type="button" className="btn w-full gap-1.5 bg-white px-2.5 py-2.5 text-[12.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-brand-200 lg:w-auto lg:px-4 lg:text-[13px]">
            <Package size={15} className="text-slate-500" />
            Мои объявления
          </button>
          <button type="button" className="btn w-full gap-1.5 bg-white px-2.5 py-2.5 text-[12.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-brand-200 lg:w-auto lg:px-4 lg:text-[13px]">
            <Heart size={15} className="text-slate-500" />
            Избранное
          </button>
          <button type="button" className="btn w-full gap-1.5 bg-white px-2.5 py-2.5 text-[12.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-brand-200 lg:w-auto lg:px-4 lg:text-[13px]">
            <MessageSquare size={15} className="text-slate-500" />
            Сообщения
          </button>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="min-w-0">
          <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
            {SECTIONS.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSection(item.key)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[12.5px] font-medium transition',
                    section === item.key
                      ? 'bg-brand-600 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200',
                  )}
                >
                  <Icon size={14} />
                  {item.label}
                </button>
              )
            })}
          </div>

          <div className="hidden rounded-2xl bg-white p-2 shadow-card ring-1 ring-slate-900/5 lg:block">
            {SECTIONS.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSection(item.key)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] transition',
                    section === item.key
                      ? 'bg-brand-50 font-semibold text-brand-700'
                      : 'font-medium text-slate-600 hover:bg-slate-50',
                  )}
                >
                  <Icon size={16} className={section === item.key ? 'text-brand-600' : 'text-slate-400'} />
                  {item.label}
                </button>
              )
            })}
            <div className="my-1.5 h-px bg-slate-100" />
            <button
              type="button"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-slate-600 hover:bg-slate-50"
            >
              <HelpCircle size={16} className="text-slate-400" />
              Помощь
            </button>
          </div>
        </nav>

        <div>
          <h2 className="mb-2 flex items-center gap-2 text-[17px] font-extrabold tracking-tight text-slate-900">
            <Diamond size={15} className="fill-brand-600 text-brand-600" />
            {active.label}
          </h2>

          {section === 'overview' && (
            <div className="space-y-3">
              {startOpen && (
                <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 text-[14.5px] font-bold text-slate-900">
                        <Diamond size={13} className="fill-brand-600 text-brand-600" />
                        Ваш старт на Avizo
                      </p>
                      <p className="mt-0.5 text-[12px] text-slate-500">Ещё 4 шага - и профиль будет готов.</p>
                    </div>
                    <span className="shrink-0 text-[11.5px] font-semibold text-brand-700">1 из 5</span>
                    <button
                      type="button"
                      onClick={() => setStartOpen(false)}
                      aria-label="Скрыть блок"
                      className="-mr-1 -mt-1 grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
                    >
                      <X size={15} />
                    </button>
                  </div>

                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full w-1/5 rounded-full bg-brand-600" />
                  </div>

                  <div className="mt-3 space-y-2">
                    {STEPS.map((step, index) => {
                      const Icon = step.icon
                      return (
                        <div
                          key={step.title}
                          className={cn(
                            'flex items-center gap-3 rounded-xl border p-3',
                            index === 0 ? 'border-brand-300 bg-brand-50/60' : 'border-slate-200',
                          )}
                        >
                          <span
                            className={cn(
                              'grid h-9 w-9 shrink-0 place-items-center rounded-lg',
                              index === 0 ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500',
                            )}
                          >
                            <Icon size={16} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-semibold text-slate-900">{step.title}</p>
                            <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">{step.text}</p>
                          </div>
                          <button
                            type="button"
                            className={cn(
                              'btn hidden shrink-0 px-3 py-2 text-[12px] sm:inline-flex',
                              index === 0
                                ? 'bg-brand-600 text-white hover:bg-brand-700'
                                : 'bg-white font-semibold text-slate-700 ring-1 ring-slate-200',
                            )}
                          >
                            {step.action}
                          </button>
                          <ChevronRight size={16} className="shrink-0 text-slate-300 sm:hidden" />
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              <ListingsBlock
                title="Мои объявления"
                items={MOCK_LISTINGS}
                emptyText="Пока нет объявлений"
              />
              <ListingsBlock title="Избранное" items={MOCK_BOOKMARKS} emptyText="Пока пусто" />
            </div>
          )}

          {section === 'listings' && (
            <ListingsBlock title="Мои объявления" items={MOCK_LISTINGS} emptyText="Пока нет объявлений" />
          )}

          {section === 'bookmarks' && (
            <ListingsBlock title="Избранное" items={MOCK_BOOKMARKS} emptyText="Пока пусто" />
          )}

          {section === 'messages' && (
            <div className="rounded-2xl bg-white p-6 text-center shadow-card ring-1 ring-slate-900/5">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
                <MessageSquare size={20} />
              </span>
              <p className="mt-3 text-[14px] font-semibold text-slate-900">Сообщений пока нет</p>
              <p className="mt-1 text-[12.5px] text-slate-500">
                Когда кто-то напишет по объявлению, переписка появится здесь.
              </p>
            </div>
          )}

          {section === 'searches' && (
            <div className="rounded-2xl bg-white p-2 shadow-card ring-1 ring-slate-900/5">
              {MOCK_SEARCHES.map((item) => (
                <div key={item.title} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-slate-50">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                    <Search size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900">{item.title}</p>
                    <p className="truncate text-[11.5px] text-slate-500">{item.meta}</p>
                  </div>
                  <Bell size={15} className="shrink-0 text-brand-600" />
                </div>
              ))}
            </div>
          )}

          {section === 'settings' && (
            <div className="rounded-2xl bg-white p-2 shadow-card ring-1 ring-slate-900/5">
              {[
                { icon: UserRound, label: 'Имя и фото', note: 'Шулейко Сергей' },
                { icon: Mail, label: 'Почта', note: 'не подтверждена' },
                { icon: Bell, label: 'Уведомления', note: 'включены' },
                { icon: BadgeCheck, label: 'Пароль и вход', note: 'сменить' },
              ].map((row) => {
                const Icon = row.icon
                return (
                  <button
                    key={row.label}
                    type="button"
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                      <Icon size={15} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-900">{row.label}</span>
                    <span className="shrink-0 text-[11.5px] text-slate-400">{row.note}</span>
                    <ChevronRight size={15} className="shrink-0 text-slate-300" />
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function ListingsBlock({
  title,
  items,
  emptyText,
}: {
  title: string
  items: { title: string; price: string; meta: string; views?: string }[]
  emptyText: string
}) {
  return (
    <section className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-slate-900/5">
      <div className="flex items-center justify-between px-1 pb-2">
        <p className="text-[13px] font-bold text-slate-900">{title}</p>
        <button type="button" className="flex items-center gap-0.5 text-[12px] font-semibold text-brand-700">
          Все
          <ChevronRight size={14} />
        </button>
      </div>
      {items.length === 0 ? (
        <p className="px-1 pb-2 text-[12.5px] text-slate-500">{emptyText}</p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.title}
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                <Package size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-slate-900">{item.title}</p>
                <p className="truncate text-[11.5px] text-slate-500">{item.meta}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[12px] font-bold text-slate-900 lg:text-[12.5px]">{item.price}</p>
                {item.views && (
                  <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-slate-400">
                    <Eye size={11} />
                    {item.views}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
