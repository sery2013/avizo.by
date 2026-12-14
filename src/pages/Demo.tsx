import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  Bookmark,
  Bot,
  Building2,
  Check,
  ChevronRight,
  Clock,
  Eye,
  Filter,
  Image as ImageIcon,
  Link2,
  Locate,
  Moon,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  ThumbsUp,
  TrendingDown,
  TrendingUp,
  Wrench,
} from 'lucide-react'
import { useSeo } from '../lib/seo'
import { cn } from '../lib/utils'

const SECTIONS = [
  { id: 'searches', label: 'Подборки' },
  { id: 'telegram', label: 'Telegram' },
  { id: 'map', label: 'Карта' },
  { id: 'radius', label: 'Радиус' },
  { id: 'price', label: 'История цены' },
  { id: 'dark', label: 'Тёмная тема' },
  { id: 'ai', label: 'ИИ-проверка' },
  { id: 'listings', label: 'Мои объявления' },
  { id: 'reviews', label: 'Ответ на отзыв' },
  { id: 'seo', label: 'Страницы под запросы' },
  { id: 'serp', label: 'В выдаче' },
  { id: 'share', label: 'Поделиться' },
  { id: 'reply', label: 'Автоответ' },
]

export function DemoPage() {
  useSeo({
    title: 'Макеты новых функций — Avizo BY',
    description: 'Черновики интерфейсов: подборки, уведомления в Telegram, карта, ИИ-проверка, кабинет.',
    noindex: true,
  })

  return (
    <div className="mx-auto w-full max-w-[980px] px-4 pb-28 pt-4">
      <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-slate-900 px-5 py-6 text-white">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">Черновик</p>
        <h1 className="mt-1 text-[22px] font-extrabold leading-tight">Макеты новых функций</h1>
        <p className="mt-2 max-w-[60ch] text-[13px] leading-relaxed text-white/75">
          Так будут выглядеть новые возможности. Данные вымышленные, кнопки не работают — это только
          внешний вид, чтобы вы выбрали, что делаем.
        </p>
      </div>

      <div className="mt-4 rounded-2xl bg-white px-4 py-3.5 ring-1 ring-slate-900/5">
        <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-slate-400">Новый дизайн ленты</p>
        <p className="mt-1 text-[13px] text-slate-600">
          Три готовых варианта на настоящих объявлениях — сравните и скажите, какой ближе.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Link to="/demo-1" className="rounded-full bg-[#C2410C] px-3.5 py-1.5 text-[12px] font-semibold text-white">
            Вариант 1 · тёплый
          </Link>
          <Link to="/demo-2" className="rounded-full bg-[#4F46E5] px-3.5 py-1.5 text-[12px] font-semibold text-white">
            Вариант 2 · прохладный
          </Link>
          <Link to="/demo-3" className="rounded-full bg-[#0F766E] px-3.5 py-1.5 text-[12px] font-semibold text-white">
            Вариант 3 · зелёный
          </Link>
          <Link to="/demo-4" className="rounded-full bg-brand-600 px-3.5 py-1.5 text-[12px] font-semibold text-white">
            Главная · компактные карточки
          </Link>
          <Link to="/demo-5" className="rounded-full bg-slate-700 px-3.5 py-1.5 text-[12px] font-semibold text-white">
            Старая главная
          </Link>
        </div>
      </div>

      <div className="no-scrollbar -mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4">
        {SECTIONS.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-600 ring-1 ring-slate-900/5"
          >
            {section.label}
          </a>
        ))}
      </div>

      <SavedSearches />
      <TelegramDigest />
      <MapNearby />
      <RadiusFilter />
      <PriceHistory />
      <DarkTheme />
      <AiModeration />
      <MyListings />
      <ReviewReply />
      <SeoPages />
      <SerpPreview />
      <ShareRow />
      <AutoReply />
    </div>
  )
}

function Section({
  id,
  icon: Icon,
  title,
  lead,
  note,
  children,
}: {
  id: string
  icon: typeof Bell
  title: string
  lead: string
  note?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="scroll-mt-4 pt-8">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Icon size={17} />
        </span>
        <div className="min-w-0">
          <h2 className="text-[16px] font-extrabold tracking-tight text-slate-900">{title}</h2>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-slate-500">{lead}</p>
        </div>
      </div>
      <div className="mt-3 rounded-2xl bg-slate-100/70 p-3 sm:p-5">{children}</div>
      {note ? <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">{note}</p> : null}
    </section>
  )
}

function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-[26px] border-[5px] border-slate-900 bg-white shadow-xl">
      {children}
    </div>
  )
}

function Chip({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'brand' | 'green' | 'amber' | 'rose' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600',
    brand: 'bg-brand-50 text-brand-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
  }
  return <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-semibold', tones[tone])}>{children}</span>
}

function Photo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'grid place-items-center bg-gradient-to-br from-slate-200 via-slate-100 to-brand-100 text-slate-400',
        className,
      )}
    >
      <ImageIcon size={20} />
    </div>
  )
}

function SavedSearches() {
  return (
    <Section
      id="searches"
      icon={Bookmark}
      title="Подборки с уведомлениями"
      lead="Человек один раз настраивает фильтр и получает сообщение, когда появляется подходящее объявление."
      note="Где живёт: профиль → «Мои подборки» и кнопка «Следить» на странице раздела с фильтрами."
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr] sm:items-start">
        <PhoneFrame>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-[13px] font-extrabold text-slate-900">Мои подборки</span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2 py-1 text-[11px] font-bold text-white">
              <Plus size={12} /> Новая
            </span>
          </div>
          <div className="space-y-2 p-3">
            {[
              { title: 'Двушка в Гродно до 500 BYN', chips: ['Гродно', '2 комнаты', 'до 500 BYN'], fresh: 3 },
              { title: 'Сантехник в Бресте', chips: ['Брест', 'Сантехника'], fresh: 1 },
              { title: 'Квартира в Минске до 700 BYN', chips: ['Минск', 'до 700 BYN'], fresh: 0 },
            ].map((item) => (
              <div key={item.title} className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12.5px] font-bold leading-tight text-slate-800">{item.title}</p>
                  {item.fresh > 0 ? <Chip tone="green">+{item.fresh}</Chip> : null}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {item.chips.map((chip) => (
                    <Chip key={chip}>{chip}</Chip>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600">
                    <Bell size={11} /> уведомления включены
                  </span>
                  <span className="inline-flex items-center gap-2 text-slate-400">
                    <Pencil size={12} />
                    <span className="text-[11px]">изменить</span>
                  </span>
                </div>
              </div>
            ))}
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700">
                <Send size={12} className="text-brand-600" /> Присылать в Telegram
              </p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-slate-400">
                Уведомления приходят в бот @avizo_by_login_bot, даже если сайт закрыт.
              </p>
            </div>
          </div>
        </PhoneFrame>

        <div className="space-y-3">
          <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <Bell size={13} className="text-brand-600" /> Уведомление на сайте
            </div>
            <div className="mt-2 flex gap-2.5">
              <Photo className="h-14 w-14 shrink-0 rounded-lg" />
              <div className="min-w-0">
                <p className="text-[12px] font-bold leading-tight text-slate-800">
                  Новое по подборке «Двушка в Гродно»
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">2 комнаты · 47 м² · 480 BYN/мес</p>
                <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-brand-600">
                  Открыть <ChevronRight size={12} />
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Кнопка в разделах</p>
            <div className="mt-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-[12px] font-bold text-white">
                <Bell size={13} /> Следить за поиском
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[12px] font-semibold text-slate-600 ring-1 ring-slate-200">
                <Filter size={13} /> Фильтры
              </span>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-slate-400">
              Нажимается прямо в ленте, когда фильтры уже выбраны: город, цена, комнаты.
            </p>
          </div>
        </div>
      </div>
    </Section>
  )
}

function TelegramDigest() {
  return (
    <Section
      id="telegram"
      icon={Send}
      title="Уведомления в Telegram"
      lead="Бот присылает новые объявления по подборке прямо в чат — с фото, ценой и кнопкой «Открыть»."
      note="Бот у нас уже есть и токен сохранён. Нужно добавить привязку аккаунта и отправку сообщений."
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr] sm:items-start">
        <PhoneFrame>
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-white">
              <Bot size={16} />
            </span>
            <div>
              <p className="text-[12px] font-bold leading-none text-slate-900">Avizo BY</p>
              <p className="mt-0.5 text-[10px] text-emerald-600">бот · онлайн</p>
            </div>
          </div>
          <div className="space-y-2 bg-[#e8eef3] p-2.5">
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#d7f0c8] px-2.5 py-2 text-[11px] text-slate-800">
              Следить за подборкой «Двушка в Гродно до 500 BYN»
            </div>
            <div className="max-w-[92%] overflow-hidden rounded-2xl rounded-bl-sm bg-white shadow-sm">
              <Photo className="h-24 w-full" />
              <div className="px-2.5 py-2">
                <p className="text-[11.5px] font-bold leading-tight text-slate-900">
                  2-комнатная квартира, Гродно
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-500">480 BYN/мес · 47 м² · 5/9 эт.</p>
                <p className="mt-1 text-[10px] text-slate-400">Опубликовано 12 минут назад</p>
                <div className="mt-1.5 rounded-lg bg-brand-600 py-1.5 text-center text-[11px] font-bold text-white">
                  Открыть на Avizo BY
                </div>
              </div>
            </div>
            <div className="max-w-[92%] rounded-2xl rounded-bl-sm bg-white px-2.5 py-2 shadow-sm">
              <p className="text-[11px] leading-relaxed text-slate-700">
                По подборке «Сантехник в Бресте» появился новый мастер: замена смесителя от 40 BYN.
              </p>
            </div>
            <div className="ml-auto max-w-[70%] rounded-2xl rounded-br-sm bg-[#d7f0c8] px-2.5 py-2 text-[11px] text-slate-800">
              Спасибо, удобно!
            </div>
          </div>
        </PhoneFrame>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-[13px] font-bold text-slate-900">Как это работает для человека</p>
          <ol className="mt-2 space-y-2">
            {[
              'Нажимает «Следить за поиском» и выбирает «Присылать в Telegram».',
              'Один раз подтверждает в боте — мы запоминаем его Telegram.',
              'Дальше бот сам пишет, когда появляется подходящее объявление.',
            ].map((step, index) => (
              <li key={step} className="flex gap-2.5">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                  {index + 1}
                </span>
                <span className="text-[12px] leading-relaxed text-slate-600">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-3 rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] font-semibold text-slate-600">Что видит владелец сайта</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              В админке — счётчик: сколько человек подписано, сколько сообщений отправлено, сколько переходов
              на сайт из бота.
            </p>
          </div>
        </div>
      </div>
    </Section>
  )
}

function MapNearby() {
  return (
    <Section
      id="map"
      icon={MapPin}
      title="Карта и «рядом со мной»"
      lead="Объявления и мастера на карте города: видно, кто работает в вашем районе."
      note="Нужен сервис карт (Яндекс.Карты или OpenStreetMap). Адрес мастера можно брать из профиля или указывать при публикации."
    >
      <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
        <div className="flex items-center gap-1 border-b border-slate-100 p-2">
          <span className="flex-1 rounded-lg bg-white px-2 py-1.5 text-center text-[11.5px] font-bold text-slate-700 ring-1 ring-slate-200">
            Список
          </span>
          <span className="flex-1 rounded-lg bg-brand-600 px-2 py-1.5 text-center text-[11.5px] font-bold text-white">
            Карта
          </span>
        </div>

        <div className="relative h-[250px] overflow-hidden bg-[#eaf0f6]">
          <div
            className="absolute inset-0 opacity-80"
            style={{
              backgroundImage:
                'linear-gradient(#dde5ee 1px, transparent 1px), linear-gradient(90deg, #dde5ee 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />
          <div className="absolute left-[8%] top-[12%] h-14 w-20 rounded-md bg-emerald-100/70" />
          <div className="absolute right-[10%] top-[8%] h-20 w-24 rounded-md bg-emerald-100/60" />
          <div className="absolute left-[30%] bottom-[22%] h-16 w-28 rounded-md bg-emerald-100/70" />
          <div className="absolute left-[45%] top-[40%] h-1.5 w-[60%] -rotate-12 rounded-full bg-white" />
          <div className="absolute left-[10%] top-[45%] h-1.5 w-[70%] rotate-6 rounded-full bg-white" />

          <span className="absolute left-[46%] top-[52%] grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-white ring-4 ring-brand-600/20">
            <Locate size={12} />
          </span>

          {[
            { left: '22%', top: '26%', label: 'от 40 BYN' },
            { left: '56%', top: '20%', label: '480 BYN' },
            { left: '34%', top: '62%', label: 'от 25 BYN' },
            { left: '68%', top: '58%', label: '2 267 BYN' },
          ].map((pin) => (
            <span
              key={pin.label}
              className="absolute -translate-x-1/2 rounded-full bg-white px-2 py-1 text-[10.5px] font-bold text-slate-800 shadow-md ring-1 ring-slate-900/5"
              style={{ left: pin.left, top: pin.top }}
            >
              {pin.label}
            </span>
          ))}
        </div>

        <div className="p-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[10.5px] font-bold text-brand-700">
              <Locate size={11} /> Рядом со мной
            </span>
            <span className="text-[10.5px] text-slate-400">14 мастеров в радиусе 3 км</span>
          </div>
          <div className="mt-2 flex gap-2.5 rounded-xl bg-slate-50 p-2.5">
            <Photo className="h-16 w-16 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="text-[12px] font-bold leading-tight text-slate-800">Сантехник, выезд по городу</p>
              <p className="mt-0.5 text-[11px] text-slate-500">от 40 BYN · Брест</p>
              <p className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600">
                <MapPin size={10} /> 1,2 км от вас
              </p>
            </div>
          </div>
        </div>
      </div>
    </Section>
  )
}

function AiModeration() {
  return (
    <Section
      id="ai"
      icon={Sparkles}
      title="ИИ-проверка новых объявлений"
      lead="Спам, мат и объявления не по теме ловятся автоматически, спорные — попадают в очередь на ваше решение."
      note="OpenRouter у нас уже настроен. Стоимость проверки одного объявления — доли копейки."
    >
      <div className="mx-auto w-full max-w-[560px] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-[13px] font-extrabold text-slate-900">Проверка объявлений</p>
            <p className="text-[10.5px] text-slate-400">4 новых за сегодня</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-emerald-700">
            <ShieldCheck size={12} /> проверять автоматически
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {[
            {
              title: 'Аренда 2-комнатной квартиры в Минске',
              tone: 'green' as const,
              verdict: 'Похоже на нормальное · 96%',
              actions: ['Опубликовать'],
            },
            {
              title: 'Срочно! Заработок от 3000 BYN в день, пиши в телеграм',
              tone: 'rose' as const,
              verdict: 'Спам · 94%',
              actions: ['Скрыть', 'Всё равно показать'],
            },
            {
              title: 'Продам iPhone 14, новый, в упаковке',
              tone: 'amber' as const,
              verdict: 'Не по теме раздела · 88%',
              actions: ['Перенести в «Услуги»', 'Скрыть'],
            },
            {
              title: 'Ремонт квартир под ключ, недорого',
              tone: 'green' as const,
              verdict: 'Похоже на нормальное · 91%',
              actions: ['Опубликовать'],
            },
          ].map((row) => (
            <div key={row.title} className="flex items-start gap-3 px-4 py-3">
              <Photo className="h-11 w-11 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold leading-tight text-slate-800">{row.title}</p>
                <div className="mt-1">
                  <Chip tone={row.tone}>{row.verdict}</Chip>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {row.actions.map((action, index) => (
                    <span
                      key={action}
                      className={cn(
                        'rounded-lg px-2 py-1 text-[10.5px] font-bold',
                        index === 0 && row.tone !== 'rose'
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {action}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 bg-slate-50 px-4 py-2.5 text-[10.5px] text-slate-500">
          <AlertTriangle size={12} className="text-amber-500" />
          Всё, что ИИ считает спорным, ждёт вас. Обычные объявления публикуются сразу.
        </div>
      </div>
    </Section>
  )
}

function MyListings() {
  return (
    <Section
      id="listings"
      icon={TrendingUp}
      title="«Мои объявления» с цифрами"
      lead="Просмотры, звонки, сколько дней осталось — и кнопки продлить, поднять, снять."
      note="Счётчики просмотров уже есть в базе. Звонки считаем по нажатию на кнопку «Позвонить»."
    >
      <div className="mx-auto w-full max-w-[560px] space-y-2.5">
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Объявления', value: '2', icon: Building2 },
            { label: 'Просмотры', value: '340', icon: Eye },
            { label: 'Звонки', value: '19', icon: Phone },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-900/5">
              <stat.icon size={14} className="text-brand-600" />
              <p className="mt-1 text-[16px] font-extrabold leading-none text-slate-900">{stat.value}</p>
              <p className="mt-0.5 text-[10px] text-slate-400">{stat.label}</p>
            </div>
          ))}
        </div>

        {[
          {
            title: 'Аренда 2-комнатной квартиры на Аэродромной',
            price: '2 267 BYN/мес',
            views: 128,
            calls: 7,
            saved: 12,
            left: 23,
            urgent: false,
          },
          {
            title: 'Аренда однокомнатной квартиры на Дзержинского',
            price: '2 800 BYN/мес',
            views: 96,
            calls: 4,
            saved: 5,
            left: 0,
            urgent: true,
          },
        ].map((item) => (
          <div key={item.title} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
            <div className="flex gap-2.5">
              <Photo className="h-14 w-14 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold leading-tight text-slate-800">{item.title}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{item.price}</p>
              </div>
              {item.urgent ? <Chip tone="amber">истекает сегодня</Chip> : <Chip tone="green">активно</Chip>}
            </div>

            <div className="mt-2 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center">
              {[
                { icon: Eye, value: item.views, label: 'просмотров' },
                { icon: Phone, value: item.calls, label: 'звонков' },
                { icon: Bookmark, value: item.saved, label: 'в избранном' },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="text-[12.5px] font-extrabold leading-none text-slate-800">{stat.value}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[9.5px] text-slate-400">
                    <stat.icon size={9} /> {stat.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2 py-1 text-[10.5px] font-bold text-white">
                <Clock size={11} /> Продлить
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10.5px] font-bold text-slate-600">
                <TrendingUp size={11} /> Поднять в топ
              </span>
              <span className="ml-auto text-[10px] text-slate-400">
                {item.urgent ? 'истекло' : `осталось ${item.left} из 30 дней`}
              </span>
            </div>
          </div>
        ))}

        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-[11px] font-semibold text-slate-600">Просмотры за 14 дней</p>
          <div className="mt-2 flex h-16 items-end gap-1">
            {[18, 26, 22, 34, 30, 44, 38, 52, 48, 60, 55, 66, 72, 64].map((value, index) => (
              <div
                key={index}
                className="flex-1 rounded-t bg-brand-500/70"
                style={{ height: `${Math.round((value / 72) * 100)}%` }}
              />
            ))}
          </div>
        </div>
      </div>
    </Section>
  )
}

function ReviewReply() {
  return (
    <Section
      id="reviews"
      icon={MessageCircle}
      title="Ответ мастера на отзыв"
      lead="Одна кнопка под отзывом — мастер отвечает публично, а карточка выглядит живой и честной."
      note="Ответ видят все посетители. Отзыв нельзя удалить, но можно ответить — это снижает конфликты."
    >
      <div className="mx-auto w-full max-w-[520px] space-y-2.5">
        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600">
              А
            </span>
            <div>
              <p className="text-[12px] font-bold text-slate-800">Андрей</p>
              <p className="flex items-center gap-0.5 text-amber-400">
                {[0, 1, 2, 3, 4].map((star) => (
                  <Star key={star} size={10} fill="currentColor" />
                ))}
                <span className="ml-1 text-[10px] text-slate-400">12 декабря</span>
              </p>
            </div>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-slate-600">
            Приехал в тот же день, поменял смеситель за полчаса, убрал за собой. Цену назвал сразу, без
            сюрпризов.
          </p>

          <div className="mt-2 rounded-lg border-l-2 border-brand-500 bg-slate-50 px-2.5 py-2">
            <p className="text-[10.5px] font-bold text-brand-700">Ответ мастера</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-600">
              Спасибо, Андрей! Рад, что всё получилось. Если понадобится помощь с трубами — пишите.
            </p>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1.5 text-[10.5px] font-bold text-white">
              <MessageCircle size={11} /> Ответить
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10.5px] font-bold text-slate-600">
              <ThumbsUp size={11} /> Полезно
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-[11px] font-semibold text-slate-600">Пока вы не ответили</p>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 p-2.5">
            <AlertTriangle size={14} className="shrink-0 text-amber-600" />
            <p className="text-[11px] leading-relaxed text-amber-800">
              Новый отзыв 3 из 5: «Долго не отвечал на звонок». Ответьте — это видят будущие клиенты.
            </p>
          </div>
        </div>
      </div>
    </Section>
  )
}

function SeoPages() {
  return (
    <Section
      id="seo"
      icon={Search}
      title="Страницы под поисковые запросы"
      lead="Отдельные страницы под частые запросы: «1-комнатная в Гомеле», «сантехник в Бресте», районы Минска."
      note="Движок пререндера у нас уже есть — он делает 287 страниц объявлений и 17 городов. Нужно добавить список новых адресов."
    >
      <div className="mx-auto w-full max-w-[560px] space-y-2">
        {[
          { url: '/city/gomel/apartments/1-komnatnye', title: '1-комнатная квартира в Гомеле — 24 объявления', hint: '24 объявления' },
          { url: '/city/brest/masters/santehnik', title: 'Сантехник в Бресте — 8 мастеров с отзывами', hint: '8 мастеров' },
          { url: '/city/minsk/apartments/rayon-malinovka', title: 'Квартиры в Малиновке, Минск — 31 объявление', hint: '31 объявление' },
        ].map((page) => (
          <div key={page.url} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
            <p className="flex items-center gap-1 text-[10.5px] text-emerald-700">
              <Link2 size={10} /> avizo.by{page.url}
            </p>
            <p className="mt-1 text-[12.5px] font-semibold text-brand-700 underline decoration-brand-200">
              {page.title}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
              Фото, цены в BYN, контакты. Обновляется автоматически — {page.hint.toLowerCase()} сегодня.
            </p>
          </div>
        ))}
        <p className="text-[10.5px] leading-relaxed text-slate-400">
          Такие страницы ловят людей, которые ищут не «доску объявлений», а конкретную вещь — и приходят
          к нам из поиска бесплатно.
        </p>
      </div>
    </Section>
  )
}

function SerpPreview() {
  return (
    <Section
      id="serp"
      icon={Star}
      title="Как это выглядит в поиске"
      lead="Хлебные крошки, звёзды рейтинга и блок вопросов-ответов — мелочи, которые заметно поднимают кликабельность."
    >
      <div className="mx-auto w-full max-w-[560px] space-y-2.5">
        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-[10.5px] text-slate-400">avizo.by › Гродно › Мастера › Сантехника</p>
          <p className="mt-0.5 text-[13px] font-semibold text-brand-700">Сантехник в Гродно — 12 мастеров, цены от 30 BYN</p>
          <p className="mt-1 flex items-center gap-1 text-[10.5px] text-amber-500">
            {[0, 1, 2, 3, 4].map((star) => (
              <Star key={star} size={10} fill="currentColor" />
            ))}
            <span className="ml-1 font-semibold text-slate-600">4,8 · 12 отзывов</span>
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Замена смесителя, устранение протечек, установка сантехники. Выезд в день обращения, отзывы
            с фото, телефон мастера.
          </p>
        </div>

        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-[11px] font-semibold text-slate-600">Блок «Частые вопросы» в выдаче</p>
          <div className="mt-2 divide-y divide-slate-100">
            {['Сколько стоит вызов сантехника в Гродно?', 'Как проверить мастера?', 'Можно ли договориться на сегодня?'].map(
              (question) => (
                <div key={question} className="flex items-center justify-between gap-2 py-2">
                  <span className="text-[11.5px] text-slate-700">{question}</span>
                  <Plus size={12} className="shrink-0 text-slate-400" />
                </div>
              ),
            )}
          </div>
        </div>
      </div>
    </Section>
  )
}

function ShareRow() {
  return (
    <Section
      id="share"
      icon={Send}
      title="«Поделиться в Telegram» в объявлении"
      lead="Сейчас пересылка спрятана внизу. Предлагаю поднять её рядом с кнопкой «Позвонить»."
    >
      <div className="mx-auto w-full max-w-[520px] space-y-2.5">
        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Сейчас</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 py-2.5 text-[12px] font-bold text-white">
              <Phone size={13} /> Позвонить
            </span>
            <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-2.5 text-[12px] font-bold text-white">
              <MessageCircle size={13} /> Viber
            </span>
          </div>
          <p className="mt-2 text-[10.5px] text-slate-400">Пересылка — мелкой ссылкой в самом низу.</p>
        </div>

        <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-600">Предлагаю</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 py-2.5 text-[12px] font-bold text-white">
              <Phone size={13} /> Позвонить
            </span>
            <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-2.5 text-[12px] font-bold text-white">
              <MessageCircle size={13} /> Viber
            </span>
            <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 text-[12px] font-bold text-white">
              <Send size={13} /> Telegram
            </span>
            <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5 text-[12px] font-bold text-slate-600">
              <Link2 size={13} /> Ссылка
            </span>
          </div>
        </div>
      </div>
    </Section>
  )
}

function AutoReply() {
  const [enabled, setEnabled] = useState(true)

  return (
    <Section
      id="reply"
      icon={Bot}
      title="Автоответ в переписке"
      lead="Первое сообщение уходит сразу: человек не уходит ждать и не думает, что объявление мёртвое."
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr] sm:items-start">
        <PhoneFrame>
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-600">
              Л
            </span>
            <p className="text-[12px] font-bold text-slate-900">Людмила</p>
          </div>
          <div className="space-y-2 bg-[#e8eef3] p-2.5">
            <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-white px-2.5 py-2 text-[11px] text-slate-800 shadow-sm">
              Здравствуйте, квартира ещё актуальна?
            </div>
            <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-[#d7f0c8] px-2.5 py-2 text-[11px] text-slate-800">
              Здравствуйте! Да, актуально. Отвечу в течение часа, если нужно — звоните.
              <span className="mt-1 block text-right text-[9px] text-slate-500">автоответ</span>
            </div>
            <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-white px-2.5 py-2 text-[11px] text-slate-800 shadow-sm">
              Отлично, можно посмотреть завтра вечером?
            </div>
          </div>
        </PhoneFrame>

        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
          <div className="flex items-center justify-between">
            <p className="text-[12.5px] font-bold text-slate-800">Автоответ включён</p>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => setEnabled(!enabled)}
              className={cn(
                'relative h-6 w-11 shrink-0 rounded-full transition',
                enabled ? 'bg-brand-600' : 'bg-slate-200',
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
                  enabled ? 'left-[22px]' : 'left-0.5',
                )}
              />
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Отправляется на первое сообщение по объявлению. Можно выключить для каждого объявления отдельно.
          </p>
          <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-[11.5px] leading-relaxed text-slate-600">
            Здравствуйте! Да, актуально. Отвечу в течение часа, если нужно — звоните.
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1.5 text-[10.5px] font-bold text-white">
              <Check size={11} /> Сохранить
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10.5px] font-bold text-slate-600">
              <Wrench size={11} /> Готовый текст
            </span>
          </div>
        </div>
      </div>
    </Section>
  )
}

function sparkPath(values: number[], width = 320, height = 74): string {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width
      const y = height - ((value - min) / span) * (height - 10) - 5
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

const PRICE_HISTORY = [1900, 1900, 1900, 1850, 1850, 1850, 1850, 1800, 1800, 1800, 1750, 1750, 1750, 1750]

function PriceHistory() {
  return (
    <Section
      id="price"
      icon={TrendingDown}
      title="История цены и «цена снижена»"
      lead="Парсер и так проверяет объявления каждые 2 часа — значит, мы видим каждое снижение цены. Покажем это покупателю."
      note="Нужна одна таблица с историей цен. Данные появляются сами, без ручной работы."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <PhoneFrame>
          <div className="p-3">
            <div className="relative h-[120px] overflow-hidden rounded-xl bg-gradient-to-br from-slate-200 via-slate-300 to-slate-400">
              <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                Собственник
              </span>
              <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                <TrendingDown size={10} /> −150 BYN
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-[19px] font-extrabold tracking-tight text-slate-900">1 750 BYN</span>
              <span className="text-[12px] text-slate-400 line-through">1 900</span>
            </div>
            <div className="mt-0.5 text-[12.5px] font-semibold text-slate-800">2-комнатная, 54 м²</div>
            <div className="text-[11.5px] text-slate-500">Немига · 4/9 эт.</div>

            <div className="mt-3 rounded-xl bg-emerald-50 px-2.5 py-2 text-[11px] font-semibold leading-snug text-emerald-800">
              Цена снижена на 150 BYN за последние 7 дней
            </div>

            <svg viewBox="0 0 320 74" className="mt-3 w-full" role="img" aria-label="График цены за две недели">
              <path d={`${sparkPath(PRICE_HISTORY)} L320 74 L0 74 Z`} fill="rgba(16,185,129,0.14)" />
              <path d={sparkPath(PRICE_HISTORY)} fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>2 недели назад</span>
              <span>сегодня</span>
            </div>
          </div>
        </PhoneFrame>

        <div className="space-y-3">
          <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-900/5">
            <p className="text-[12px] font-bold text-slate-900">Сравнение с районом</p>
            <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
              Похожие двушки в Немиге сдают в среднем за <b className="text-slate-800">1 900 BYN</b>. Эта — на 8% дешевле.
            </p>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full w-[92%] rounded-full bg-brand-500" />
            </div>
            <div className="mt-1 flex justify-between text-[10.5px] text-slate-400">
              <span>1 600</span>
              <span>средняя 1 900</span>
              <span>2 300</span>
            </div>
          </div>
          <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-900/5">
            <p className="text-[12px] font-bold text-slate-900">Что это даёт</p>
            <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-slate-500">
              <li>• Объявления со снижением цены звонят в 2–3 раза чаще</li>
              <li>• Видно честную картину: цена держится или падает</li>
              <li>• Владельцу — повод снизить цену, если висит без звонков</li>
            </ul>
          </div>
        </div>
      </div>
    </Section>
  )
}

const RADIUS_OPTIONS = [
  { label: '500 м', km: 0.5, count: 7, scale: 0.42 },
  { label: '1 км', km: 1, count: 14, scale: 0.62 },
  { label: '3 км', km: 3, count: 38, scale: 0.9 },
]

const RADIUS_PINS = [
  { left: '30%', top: '30%', label: '1 750 BYN', km: 0.4 },
  { left: '62%', top: '26%', label: '480 BYN', km: 0.8 },
  { left: '38%', top: '66%', label: 'от 25 BYN', km: 1.6 },
  { left: '72%', top: '62%', label: '2 267 BYN', km: 2.4 },
]

function RadiusFilter() {
  const [active, setActive] = useState(RADIUS_OPTIONS[1])
  return (
    <Section
      id="radius"
      icon={Locate}
      title="Фильтр «рядом со мной» и радиус на карте"
      lead="Один тап — и на карте остаются только объявления в выбранном радиусе от человека. Для аренды это главный фильтр после цены."
      note="Работает на уже существующей карте. Нужно разрешение на геолокацию и фильтр по расстоянию."
    >
      <div className="mx-auto w-full max-w-[420px] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
        <div className="flex items-center gap-1.5 p-2">
          {RADIUS_OPTIONS.map((option) => (
            <button
              key={option.label}
              type="button"
              onClick={() => setActive(option)}
              className={cn(
                'flex-1 rounded-lg px-2 py-1.5 text-[11.5px] font-bold transition',
                active.label === option.label
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="relative h-[260px] overflow-hidden bg-[#eaf0f6]">
          <div
            className="absolute inset-0 opacity-80"
            style={{
              backgroundImage:
                'linear-gradient(#dde5ee 1px, transparent 1px), linear-gradient(90deg, #dde5ee 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />
          <div className="absolute left-[8%] top-[12%] h-14 w-20 rounded-md bg-emerald-100/70" />
          <div className="absolute right-[10%] top-[8%] h-20 w-24 rounded-md bg-emerald-100/60" />
          <div className="absolute left-[30%] bottom-[22%] h-16 w-28 rounded-md bg-emerald-100/70" />

          <span
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-500 bg-brand-500/10 transition-all duration-300"
            style={{ width: `${active.scale * 260}px`, height: `${active.scale * 260}px` }}
          />
          <span className="absolute left-1/2 top-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand-600 text-white ring-4 ring-brand-600/20">
            <Locate size={12} />
          </span>

          {RADIUS_PINS.filter((pin) => pin.km <= active.km).map((pin) => (
            <span
              key={pin.label}
              className="absolute -translate-x-1/2 rounded-full bg-white px-2 py-1 text-[10.5px] font-bold text-slate-800 shadow-md ring-1 ring-slate-900/5"
              style={{ left: pin.left, top: pin.top }}
            >
              {pin.label}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between p-2.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[10.5px] font-bold text-brand-700">
            <Locate size={11} /> Рядом со мной
          </span>
          <span className="text-[10.5px] text-slate-500">
            {active.count} объявлений в радиусе {active.label}
          </span>
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-400">Нажмите 500 м / 1 км / 3 км — макет перестроится</p>
    </Section>
  )
}

function DarkTheme() {
  const [dark, setDark] = useState(true)
  return (
    <Section
      id="dark"
      icon={Moon}
      title="Тёмная тема"
      lead="Вечером экран телефона бьёт по глазам. Тёмная тема включается сама по системной настройке и запоминается."
      note="Работает на CSS-переменных: цвета меняются в одном месте, страницы переписывать не нужно."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { key: false, label: 'Светлая', icon: Sun },
          { key: true, label: 'Тёмная', icon: Moon },
        ].map((variant) => (
          <div key={variant.label} className="mx-auto w-full max-w-[300px]">
            <div className="mb-2 flex items-center justify-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
              <variant.icon size={13} /> {variant.label}
            </div>
            <div
              className={cn(
                'overflow-hidden rounded-[24px] border-[5px] shadow-xl',
                variant.key ? 'border-slate-800 bg-slate-900' : 'border-slate-900 bg-white',
              )}
            >
              <div className={cn('px-3 pb-3 pt-4', variant.key ? 'text-slate-100' : 'text-slate-900')}>
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-extrabold">Avizo BY</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                      variant.key ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    Минск
                  </span>
                </div>
                <div
                  className={cn(
                    'mt-3 rounded-xl p-2.5 ring-1',
                    variant.key ? 'bg-slate-800/70 ring-slate-700' : 'bg-white ring-slate-200',
                  )}
                >
                  <div
                    className={cn(
                      'h-[86px] rounded-lg',
                      variant.key
                        ? 'bg-gradient-to-br from-slate-700 to-slate-800'
                        : 'bg-gradient-to-br from-slate-200 to-slate-300',
                    )}
                  />
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-[15px] font-extrabold">1 750 BYN</span>
                    <span className={cn('text-[10.5px]', variant.key ? 'text-emerald-400' : 'text-emerald-600')}>
                      −150
                    </span>
                  </div>
                  <div className={cn('text-[11.5px]', variant.key ? 'text-slate-400' : 'text-slate-500')}>
                    2-комнатная, 54 м² · Немига
                  </div>
                </div>
                <div
                  className={cn(
                    'mt-2.5 rounded-xl p-2.5 text-[11px]',
                    variant.key ? 'bg-slate-800/70 text-slate-300' : 'bg-slate-50 text-slate-600',
                  )}
                >
                  Так выглядит лента ночью: тёмный фон, приглушённые подписи, акцент остаётся синим.
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-center gap-3">
        <span className="text-[12px] font-semibold text-slate-600">Тёмная тема</span>
        <button
          type="button"
          role="switch"
          aria-checked={dark}
          onClick={() => setDark(!dark)}
          className={cn(
            'relative h-6 w-11 rounded-full transition-colors',
            dark ? 'bg-brand-600' : 'bg-slate-300',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
              dark ? 'left-[22px]' : 'left-0.5',
            )}
          />
        </button>
        <span className="text-[11.5px] text-slate-400">{dark ? 'включена' : 'выключена'}</span>
      </div>
    </Section>
  )
}
