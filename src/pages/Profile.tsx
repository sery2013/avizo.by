import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  BellRing,
  Bookmark,
  Building2,
  Camera,
  Check,
  ChevronRight,
  Diamond,
  EyeOff,
  Heart,
  HelpCircle,
  Loader2,
  LogOut,
  LayoutGrid,
  MailWarning,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useBookmarks } from '../hooks/useBookmarks'
import { useToast } from '../hooks/useToast'
import { useUnreadMessages } from '../hooks/useUnreadMessages'
import { useSavedSearches } from '../hooks/useSavedSearches'
import { AuthSheet } from '../components/AuthSheet'
import { PhoneVerifySheet } from '../components/PhoneVerifySheet'
import { MyEntryRow } from '../components/ListingCards'
import { ListingStatsBlock } from '../components/ListingStatsBlock'
import { listingPath } from '../lib/slug'
import { EmptyState } from '../components/ui/EmptyState'
import { RowSkeleton } from '../components/ui/Skeleton'
import {
  deleteListing,
  errorMessage,
  uploadAvatar,
  fetchEntriesByIds,
  fetchMyEntries,
  setListingActive,
  type ListingKind,
} from '../lib/queries'
import type { FeedEntry, ItemType } from '../lib/types'
import { cn, formatNumber, initials, plural } from '../lib/utils'
import { ThemeToggle } from '../components/ui/ThemeToggle'
import { PushSettingsCard } from '../components/PushSettingsCard'
import { TelegramCard } from '../components/TelegramCard'
import { usePriceDrops, type PriceKind } from '../lib/priceHistory'

const DROPS_SEEN_KEY = 'avizo-drops-seen'

function maskPhone(phone: string): string {
  const local = phone.replace(/\D/g, '').slice(-9)
  return `+375 (${local.slice(0, 2)}) ${local.slice(2, 5)}-••-${local.slice(7)}`
}

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
]

function sinceLabel(iso?: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return `На Avizo с ${MONTHS_GENITIVE[date.getMonth()]} ${date.getFullYear()}`
}

function readDropsSeen(): number {
  try {
    return Number(localStorage.getItem(DROPS_SEEN_KEY) ?? 0) || 0
  } catch {
    return 0
  }
}

/** Цены, которые изменились после прошлого просмотра избранного. */
function countFreshDrops(drops: Record<string, { changedAt: string } | null>, seenAt: number): number {
  return Object.values(drops).filter((drop) => drop && new Date(drop.changedAt).getTime() > seenAt).length
}

function daysLeft(iso?: string | null): number | null {
  if (!iso) return null
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return null
  return Math.max(0, Math.ceil((time - Date.now()) / 86400000))
}

function bookmarksToRefs(items: { item_type: ItemType; item_id: string }[]) {
  return items
    .filter((item) => item.item_type === 'apartment' || item.item_type === 'service')
    .map((item) => ({ kind: item.item_type as PriceKind, id: item.item_id }))
}

function kindOf(entry: FeedEntry): ListingKind {
  if (entry.kind === 'apartment') return 'apartment'
  if (entry.kind === 'deal') return 'deal'
  return entry.item.section === 'repair' ? 'repair' : 'service'
}

function itemTypeOf(entry: FeedEntry): ItemType {
  if (entry.kind === 'apartment') return 'apartment'
  if (entry.kind === 'service') return 'service'
  return 'deal'
}

export function ProfilePage() {
  const navigate = useNavigate()
  const { user, profile, isAdmin, loading, signOut, displayName, updateProfile, emailConfirmed, refreshProfile } =
    useAuth()
  const avatarInput = useRef<HTMLInputElement>(null)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const { items: bookmarkItems, count: bookmarksCount } = useBookmarks()
  const bookmarkDrops = usePriceDrops(useMemo(() => bookmarksToRefs(bookmarkItems), [bookmarkItems]))
  const dropCount = Object.values(bookmarkDrops).filter(Boolean).length
  const { rows: savedSearches } = useSavedSearches()
  const savedNewCount = savedSearches.reduce((sum, row) => sum + row.count, 0)
  const { show } = useToast()
  const unreadMessages = useUnreadMessages()
  const [authOpen, setAuthOpen] = useState(false)
  const [myCount, setMyCount] = useState<number | null>(null)
  const [verifyOpen, setVerifyOpen] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [nameBusy, setNameBusy] = useState(false)
  const [startOpen, setStartOpen] = useState(true)

  const saveName = async () => {
    const value = nameDraft.trim().slice(0, 60)
    if (!value) {
      show('Введите имя', 'error')
      return
    }
    setNameBusy(true)
    try {
      await updateProfile({ full_name: value })
      setNameOpen(false)
      show('Имя сохранено', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setNameBusy(false)
    }
  }

  useEffect(() => {
    if (!user) {
      setMyCount(null)
      return
    }
    let active = true
    fetchMyEntries(user.id)
      .then((entries) => {
        if (active) setMyCount(entries.length)
      })
      .catch(() => {
        if (active) setMyCount(null)
      })
    return () => {
      active = false
    }
  }, [user])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 pt-4 lg:px-6">
        <div className="card flex items-center gap-3 p-4">
          <div className="skeleton h-14 w-14 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4 w-32" />
            <div className="skeleton h-3 w-40" />
          </div>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 pt-4 lg:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-600 to-indigo-700 p-6 text-white shadow-lg">
          <div className="absolute -right-6 -top-8 h-32 w-32 rounded-full bg-white/10" />
          <div className="absolute -bottom-10 -left-4 h-28 w-28 rounded-full bg-white/10" />
          <div className="relative">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 backdrop-blur">
              <UserIcon size={24} />
            </div>
            <h1 className="mt-4 text-[23px] font-extrabold leading-tight tracking-tight">
              Войдите в Avizo BY
            </h1>
            <p className="mt-1.5 max-w-[290px] text-[15px] leading-relaxed text-white/80">
              Сохраняйте объявления, размещайте свои и оставляйте отзывы мастерам и заведениям.
            </p>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-[16px] font-semibold text-brand-700 shadow-sm transition active:scale-[.99]"
            >
              Войти или зарегистрироваться
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <Benefit icon={<Heart size={17} />} title="Всё в одном месте" text="Жильё, мастера, услуги и акции города" />
          <Benefit icon={<Plus size={17} />} title="Свои объявления" text="Публикуйте и управляйте бесплатно" />
          <Benefit icon={<Sparkles size={17} />} title="Отзывы и рейтинги" text="Оценивайте мастеров и акции города" />
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={() => navigate('/profile/bookmarks')}
            className="flex w-full items-center justify-between rounded-2xl bg-white px-4 py-3.5 shadow-sm ring-1 ring-slate-900/5"
          >
            <span className="flex items-center gap-2.5 text-[16px] font-semibold text-slate-700">
              <Bookmark size={18} className="text-brand-600" />
              Избранное
            </span>
            <span className="flex items-center gap-1 text-[14.5px] text-slate-400">
              {bookmarksCount}
              <ChevronRight size={16} />
            </span>
          </button>
        </div>

        <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
      </div>
    )
  }

  const since = sinceLabel(profile?.created_at)
  const startSteps = [
    {
      key: 'listing',
      icon: Plus,
      title: 'Подайте первое объявление',
      text: 'Нужны только фото, заголовок и цена. Размещение бесплатное.',
      action: 'Подать объявление',
      to: '/new',
      done: (myCount ?? 0) > 0,
    },
    {
      key: 'phone',
      icon: Phone,
      title: 'Подтвердите телефон',
      text: 'Появится зелёная галочка, и люди охотнее отвечают.',
      action: 'Подтвердить',
      onClick: () => setVerifyOpen(true),
      done: Boolean(profile?.phone_verified_at),
    },
    {
      key: 'name',
      icon: UserIcon,
      title: 'Укажите имя',
      text: 'Так вас увидят в объявлениях и переписке.',
      action: 'Указать',
      onClick: () => {
        setNameDraft(displayName === 'Пользователь' ? '' : displayName)
        setNameOpen(true)
      },
      done: displayName !== 'Пользователь',
    },
    {
      key: 'bookmarks',
      icon: Heart,
      title: 'Сохраните объявление в избранное',
      text: 'Так вы не потеряете то, что понравилось.',
      action: 'Смотреть ленту',
      to: '/',
      done: bookmarksCount > 0,
    },
    {
      key: 'search',
      icon: BellRing,
      title: 'Сохраните подборку',
      text: 'Пришлём уведомление, когда появится подходящее объявление.',
      action: 'Мои подборки',
      to: '/profile/searches',
      done: savedSearches.length > 0,
    },
  ]
  const doneCount = startSteps.filter((step) => step.done).length
  const firstOpen = startSteps.findIndex((step) => !step.done)

  const stats = [
    { label: 'Объявлений', value: myCount ?? 0, note: 'мои публикации' },
    {
      label: 'В избранном',
      value: bookmarksCount,
      note: dropCount > 0 ? `${dropCount} подешевело` : 'сохранённые',
    },
    {
      label: 'Подборок',
      value: savedSearches.length,
      note: savedNewCount > 0 ? `${savedNewCount} новых` : 'уведомления',
    },
    {
      label: 'Сообщений',
      value: unreadMessages,
      note: unreadMessages > 0 ? 'новых' : 'нет новых',
    },
  ]

  const navItems: { label: string; icon: typeof LayoutGrid; to?: string; value?: number; accent?: boolean }[] = [
    { label: 'Обзор', icon: LayoutGrid },
    { label: 'Мои объявления', icon: Package, to: '/profile/listings', value: myCount ?? undefined },
    { label: 'Избранное', icon: Heart, to: '/profile/bookmarks', value: bookmarksCount, accent: dropCount > 0 },
    {
      label: 'Мои подборки',
      icon: BellRing,
      to: '/profile/searches',
      value: savedNewCount || savedSearches.length || undefined,
      accent: savedNewCount > 0,
    },
    {
      label: 'Сообщения',
      icon: MessageSquare,
      to: '/profile/messages',
      value: unreadMessages || undefined,
      accent: unreadMessages > 0,
    },
    { label: 'Мои обращения', icon: ShieldCheck, to: '/profile/reports' },
  ]
  if (isAdmin) navItems.push({ label: 'Админ-панель', icon: ShieldCheck, to: '/admin' })

  return (
    <div className="mx-auto w-full max-w-[1170px] px-4 pt-4 pb-8 lg:px-6">
      {profile?.blocked_at && (
        <section className="mb-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-200">
          <p className="text-[15px] font-bold text-rose-700">Аккаунт заблокирован</p>
          <p className="mt-1 text-[14px] leading-relaxed text-rose-700/90">
            Причина: {profile.blocked_reason ?? 'нарушение правил'}. Объявления скрыты, новые подать нельзя.
            Если считаете блокировку ошибкой, напишите на sergeishuleiko@gmail.com.
          </p>
        </section>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5 lg:p-5">
        <div className="flex items-center gap-3.5">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              aria-label="Загрузить аватар"
              className="group relative block h-14 w-14 overflow-hidden rounded-full ring-4 ring-slate-100 lg:h-16 lg:w-16"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-14 w-14 rounded-full object-cover lg:h-16 lg:w-16"
                />
              ) : (
                <span className="grid h-14 w-14 place-items-center rounded-full bg-[linear-gradient(140deg,#2563eb,#0a2350)] text-[19px] font-bold text-white lg:h-16 lg:w-16 lg:text-[21px]">
                  {initials(profile?.full_name, user.email)}
                </span>
              )}
              <span className="absolute inset-0 grid place-items-center bg-slate-900/45 text-white opacity-0 transition group-hover:opacity-100">
                {avatarBusy ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
              </span>
            </button>
            <input
              ref={avatarInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file || !user) return
                setAvatarBusy(true)
                try {
                  const url = await uploadAvatar(file, user.id)
                  await updateProfile({ avatar_url: url })
                  show('Аватар обновлён', 'success')
                } catch (error) {
                  show(errorMessage(error), 'error')
                } finally {
                  setAvatarBusy(false)
                }
              }}
            />
            <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full bg-white shadow-sm">
              <BadgeCheck size={16} className="text-brand-600" />
            </span>
          </div>

          <div className="min-w-0">
            <h1 className="truncate text-[21px] font-extrabold tracking-tight text-slate-900 lg:text-[24px]">
              {displayName}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[13px] font-semibold',
                  emailConfirmed ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700',
                )}
              >
                {emailConfirmed ? <BadgeCheck size={11} /> : <MailWarning size={11} />}
                <span className="sm:hidden">Почта</span>
                <span className="hidden sm:inline">
                  {emailConfirmed ? 'Почта подтверждена' : 'Почта не подтверждена'}
                </span>
              </span>
              {profile?.phone_verified_at && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[13px] font-semibold text-emerald-700">
                  <Phone size={11} />
                  <span className="sm:hidden">Телефон</span>
                  <span className="hidden sm:inline">Телефон подтверждён</span>
                </span>
              )}
              {isAdmin && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-1.5 py-0.5 text-[13px] font-semibold text-white">
                  <ShieldCheck size={11} />
                  Администратор
                </span>
              )}
              {since && <span className="text-[13.5px] text-slate-500">{since}</span>}
            </div>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="text-[13px] text-slate-500">{stat.label}</p>
              <p className="mt-0.5 text-[22px] font-extrabold leading-none text-slate-900">
                {formatNumber(stat.value)}
              </p>
              <p className="mt-1 text-[13px] text-slate-400">{stat.note}</p>
            </div>
          ))}
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/new')}
            className="btn btn-primary w-full gap-1.5 px-4 py-2.5 text-[15px] sm:col-span-2 lg:col-span-1 lg:w-auto"
          >
            <Plus size={16} />
            Подать объявление
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile/listings')}
            className="btn w-full gap-1.5 bg-white px-2.5 py-2.5 text-[14.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-brand-200 lg:w-auto lg:px-4 lg:text-[15px]"
          >
            <Package size={15} className="text-slate-500" />
            Мои объявления
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile/bookmarks')}
            className="btn w-full gap-1.5 bg-white px-2.5 py-2.5 text-[14.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-brand-200 lg:w-auto lg:px-4 lg:text-[15px]"
          >
            <Heart size={15} className="text-slate-500" />
            Избранное
          </button>
          <button
            type="button"
            onClick={() => navigate('/profile/messages')}
            className="btn w-full gap-1.5 bg-white px-2.5 py-2.5 text-[14.5px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-brand-200 lg:w-auto lg:px-4 lg:text-[15px]"
          >
            <MessageSquare size={15} className="text-slate-500" />
            Сообщения
          </button>
        </div>
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="min-w-0">
          <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = !item.to
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => item.to && navigate(item.to)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[14.5px] font-medium transition',
                    active ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200',
                  )}
                >
                  <Icon size={14} />
                  {item.label}
                  {item.value !== undefined && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 text-[12.5px] font-bold',
                        item.accent ? 'bg-rose-500 text-white' : active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {item.value}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="hidden rounded-2xl bg-white p-2 shadow-card ring-1 ring-slate-900/5 lg:block">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = !item.to
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => item.to && navigate(item.to)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[15px] transition',
                    active ? 'bg-brand-50 font-semibold text-brand-700' : 'font-medium text-slate-600 hover:bg-slate-50',
                  )}
                >
                  <Icon size={16} className={active ? 'text-brand-600' : 'text-slate-400'} />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.value !== undefined && (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[13px] font-semibold',
                        item.accent ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {item.value}
                    </span>
                  )}
                </button>
              )
            })}
            <div className="my-1.5 h-px bg-slate-100" />
            <a
              href="https://t.me/avizo_by"
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium text-slate-600 hover:bg-slate-50"
            >
              <HelpCircle size={16} className="text-slate-400" />
              Помощь
            </a>
          </div>
        </nav>

        <div className="min-w-0">
          <h2 className="mb-2 flex items-center gap-2 text-[19px] font-extrabold tracking-tight text-slate-900">
            <Diamond size={15} className="fill-brand-600 text-brand-600" />
            Обзор
          </h2>

          {startOpen && doneCount < startSteps.length && (
            <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[16.5px] font-bold text-slate-900">
                    <Diamond size={13} className="fill-brand-600 text-brand-600" />
                    Ваш старт на Avizo
                  </p>
                  <p className="mt-0.5 text-[14px] text-slate-500">
                    {doneCount === 0
                      ? 'Пять коротких шагов, чтобы вас начали находить.'
                      : `Готово ${doneCount} из ${startSteps.length}. Осталось ${startSteps.length - doneCount}.`}
                  </p>
                </div>
                <span className="shrink-0 text-[13.5px] font-semibold text-brand-700">
                  {doneCount} из {startSteps.length}
                </span>
                <button
                  type="button"
                  onClick={() => setStartOpen(false)}
                  aria-label="Скрыть блок"
                  className="-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all"
                  style={{ width: `${Math.round((doneCount / startSteps.length) * 100)}%` }}
                />
              </div>

              <div className="mt-3 space-y-2">
                {startSteps.map((step, index) => {
                  const Icon = step.icon
                  const highlight = index === firstOpen
                  return (
                    <div
                      key={step.key}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border p-3',
                        highlight ? 'border-brand-300 bg-brand-50' : 'border-slate-200',
                        step.done && 'opacity-70',
                      )}
                    >
                      <span
                        className={cn(
                          'grid h-9 w-9 shrink-0 place-items-center rounded-lg',
                          step.done
                            ? 'bg-emerald-50 text-emerald-600'
                            : highlight
                              ? 'bg-brand-100 text-brand-700'
                              : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        {step.done ? <Check size={16} /> : <Icon size={16} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold text-slate-900">{step.title}</p>
                        <p className="mt-0.5 text-[13.5px] leading-snug text-slate-500">{step.text}</p>
                      </div>
                      {step.done ? (
                        <span className="hidden shrink-0 text-[13.5px] font-semibold text-emerald-600 sm:inline">
                          Готово
                        </span>
                      ) : step.to ? (
                        <Link
                          to={step.to}
                          className={cn(
                            'btn hidden shrink-0 px-3 py-2 text-[14px] sm:inline-flex',
                            highlight
                              ? 'bg-brand-600 text-white hover:bg-brand-700'
                              : 'bg-white font-semibold text-slate-700 ring-1 ring-slate-200',
                          )}
                        >
                          {step.action}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={step.onClick}
                          className={cn(
                            'btn hidden shrink-0 px-3 py-2 text-[14px] sm:inline-flex',
                            highlight
                              ? 'bg-brand-600 text-white hover:bg-brand-700'
                              : 'bg-white font-semibold text-slate-700 ring-1 ring-slate-200',
                          )}
                        >
                          {step.action}
                        </button>
                      )}
                      <ChevronRight size={16} className="shrink-0 text-slate-300 sm:hidden" />
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section
            className={cn(
              'rounded-2xl bg-white p-2 shadow-card ring-1 ring-slate-900/5',
              startOpen && doneCount < startSteps.length && 'mt-3',
            )}
          >
            {!nameOpen ? (
              <button
                type="button"
                onClick={() => {
                  setNameDraft(displayName === 'Пользователь' ? '' : displayName)
                  setNameOpen(true)
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                  <UserIcon size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-slate-900">Имя в объявлениях</span>
                  <span className="block truncate text-[13.5px] text-slate-500">{displayName}</span>
                </span>
                <Pencil size={15} className="shrink-0 text-slate-400" />
              </button>
            ) : (
              <div className="p-2">
                <label className="block text-[13.5px] font-medium text-slate-400">Ваше имя</label>
                <input
                  value={nameDraft}
                  onChange={(event) => setNameDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void saveName()
                    if (event.key === 'Escape') setNameOpen(false)
                  }}
                  maxLength={60}
                  autoFocus
                  placeholder="Например: Сергей"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[16px] font-semibold text-slate-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void saveName()}
                    disabled={nameBusy}
                    className="btn-primary flex-1 px-4 py-2 text-[15px]"
                  >
                    {nameBusy ? 'Сохраняем…' : 'Сохранить'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNameOpen(false)}
                    className="rounded-xl bg-slate-100 px-4 py-2 text-[15px] font-semibold text-slate-600"
                  >
                    Отмена
                  </button>
                </div>
                <p className="mt-1.5 text-[13px] text-slate-400">
                  Это имя увидят те, кому вы пишете, и кто пишет вам.
                </p>
              </div>
            )}

            <div className="flex items-center gap-3 rounded-xl px-3 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                <MailWarning size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-slate-900">Почта</p>
                <p className="truncate text-[13.5px] text-slate-500">{profile?.email || user.email}</p>
              </div>
              <span
                className={cn(
                  'shrink-0 text-[13.5px] font-semibold',
                  emailConfirmed ? 'text-emerald-600' : 'text-amber-600',
                )}
              >
                {emailConfirmed ? 'подтверждена' : 'не подтверждена'}
              </span>
            </div>

            <div className="flex items-center gap-3 rounded-xl px-3 py-3">
              <span
                className={cn(
                  'grid h-9 w-9 shrink-0 place-items-center rounded-lg',
                  profile?.phone_verified_at ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500',
                )}
              >
                <Phone size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-slate-900">Телефон</p>
                <p className="truncate text-[13.5px] text-slate-500">
                  {profile?.phone_verified_at
                    ? `Подтверждён${profile.phone ? ` · ${maskPhone(profile.phone)}` : ''}`
                    : 'Не подтверждён · появится зелёная галочка'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyOpen(true)}
                className="shrink-0 rounded-lg bg-brand-50 px-3 py-1.5 text-[14px] font-semibold text-brand-700"
              >
                {profile?.phone_verified_at ? 'Изменить' : 'Подтвердить'}
              </button>
            </div>
          </section>

          <PushSettingsCard userId={user.id} />
          <TelegramCard />

          <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5">
            <p className="text-[15px] font-bold text-slate-900">Оформление</p>
            <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate-500">
              Тёмная тема меньше утомляет глаза вечером. «Как в телефоне» включается сама вместе с системной настройкой.
            </p>
            <div className="mt-2.5">
              <ThemeToggle />
            </div>
          </section>

          <button
            type="button"
            onClick={async () => {
              try {
                await signOut()
                show('Вы вышли из аккаунта', 'info')
              } catch (error) {
                show(errorMessage(error), 'error')
              }
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 text-[15px] font-semibold text-rose-500 shadow-card ring-1 ring-slate-900/5 transition active:scale-[.99]"
          >
            <LogOut size={16} />
            Выйти
          </button>

          <p className="mt-4 text-center text-[13px] leading-relaxed text-slate-400">
            Avizo BY · объявления публикуют пользователи
            <br />
            Мы не берём комиссию за просмотры
          </p>
        </div>
      </div>

      <PhoneVerifySheet
        open={verifyOpen}
        onClose={() => setVerifyOpen(false)}
        onVerified={() => void refreshProfile()}
      />
    </div>
  )
}

function Benefit({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-900/5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
      <div className="min-w-0">
        <p className="text-[15.5px] font-semibold text-slate-800">{title}</p>
        <p className="text-[13.5px] leading-snug text-slate-500">{text}</p>
      </div>
    </div>
  )
}

export function BookmarksPage() {
  const navigate = useNavigate()
  const { items } = useBookmarks()
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | ItemType>('all')
  const [authOpen, setAuthOpen] = useState(false)

  const load = useCallback(async () => {
    if (!items.length) {
      setEntries([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const data = await fetchEntriesByIds(items)
      setEntries(data)
    } catch (error) {
      console.warn(error)
      setEntries([])
    } finally {
      setLoading(false)
    }
  }, [items])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(
    () => (filter === 'all' ? entries : entries.filter((entry) => itemTypeOf(entry) === filter)),
    [entries, filter],
  )

  const drops = usePriceDrops(useMemo(() => bookmarksToRefs(items), [items]))
  const droppedEntries = entries.filter((entry) => drops[`${entry.kind}:${entry.item.id}`])
  const [seenAt, setSeenAt] = useState(readDropsSeen)
  const freshDrops = countFreshDrops(drops, seenAt)

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pt-3 lg:px-6">
      <PageHeader title="Избранное" subtitle={`${entries.length} ${plural(entries.length, 'объявление', 'объявления', 'объявлений')}`} />

      {droppedEntries.length > 0 && (
        <div className="mt-3 rounded-2xl bg-emerald-50 p-3.5 ring-1 ring-emerald-600/15">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[15.5px] font-semibold text-emerald-800">
                {freshDrops > 0 ? 'Новые снижения цены' : 'Цены снизились'}
              </p>
              <p className="mt-0.5 text-[13.5px] text-emerald-700/80">
                {droppedEntries.length}{' '}
                {plural(droppedEntries.length, 'объявление', 'объявления', 'объявлений')} из избранного подешевело
              </p>
            </div>
            {freshDrops > 0 && (
              <button
                type="button"
                onClick={() => {
                  const now = Date.now()
                  try {
                    localStorage.setItem(DROPS_SEEN_KEY, String(now))
                  } catch {
                    /* приватный режим - просто скрываем метку на этот раз */
                  }
                  setSeenAt(now)
                }}
                className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[13px] font-semibold text-emerald-700 ring-1 ring-emerald-600/15"
              >
                Отметить просмотренным
              </button>
            )}
          </div>
          <div className="mt-2.5 space-y-1.5">
            {droppedEntries.slice(0, 5).map((entry) => {
              const drop = drops[`${entry.kind}:${entry.item.id}`]
              if (!drop) return null
              const isFresh = new Date(drop.changedAt).getTime() > seenAt
              return (
                <button
                  key={`${entry.kind}-${entry.item.id}`}
                  type="button"
                  onClick={() => navigate(listingPath(entry.kind, entry.item.id, entry.item.title))}
                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold text-slate-800">
                      {entry.item.title}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[13.5px] text-slate-500">
                      <span className="line-through">{formatNumber(drop.from)}</span>
                      <span className="text-slate-300">→</span>
                      <span className="font-semibold text-slate-700">{formatNumber(drop.to)} BYN</span>
                      {isFresh && (
                        <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[11.5px] font-bold uppercase text-white">
                          новое
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[13px] font-bold text-white">
                    −{formatNumber(drop.diff)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {[
          { value: 'all' as const, label: 'Все' },
          { value: 'apartment' as const, label: 'Квартиры' },
          { value: 'service' as const, label: 'Мастера и услуги' },
          { value: 'deal' as const, label: 'Акции' },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setFilter(option.value)}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-2 text-[14.5px] font-semibold transition',
              filter === option.value ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="mt-3.5">
        {loading ? (
          <RowSkeleton count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Heart size={28} />}
            title="Пока пусто"
            description="Нажимайте на сердечко в объявлениях - они появятся здесь и синхронизируются с аккаунтом."
            actionLabel="Смотреть объявления"
            onAction={() => navigate('/')}
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((entry) => (
              <MyEntryRow
                key={`${entry.kind}-${entry.item.id}`}
                entry={entry}
                onOpen={() => navigate(listingPath(entry.kind, entry.item.id, entry.item.title))}
                badge={
                  drops[`${entry.kind}:${entry.item.id}`] ? (
                    <span className="chip bg-emerald-50 text-emerald-700">
                      Цена снизилась на {formatNumber(drops[`${entry.kind}:${entry.item.id}`]!.diff)} BYN (
                      {drops[`${entry.kind}:${entry.item.id}`]!.percent}%)
                    </span>
                  ) : undefined
                }
                actions={
                  <button
                    type="button"
                    onClick={() => navigate(listingPath(entry.kind, entry.item.id, entry.item.title))}
                    className="btn-ghost px-3 py-2 text-[14px]"
                  >
                    Открыть
                  </button>
                }
              />
            ))}
          </div>
        )}
      </div>

      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}

export function MyListingsPage() {
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const { show } = useToast()
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) {
      setEntries([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      setEntries(await fetchMyEntries(user.id))
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [user, show])

  useEffect(() => {
    void load()
  }, [load])

  const runAction = async (id: string, action: () => Promise<void>, message: string) => {
    setBusyId(id)
    try {
      await action()
      show(message, 'success')
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (!authLoading && !user) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 py-10 text-center">
        <p className="text-[16px] font-semibold text-slate-800">Войдите, чтобы управлять объявлениями</p>
        <button type="button" onClick={() => navigate('/profile')} className="btn-primary mx-auto mt-4 px-5">
          Перейти в профиль
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pt-3 lg:px-6">
      <PageHeader title="Мои объявления" subtitle={`${entries.length} ${plural(entries.length, 'публикация', 'публикации', 'публикаций')}`} />

      <button
        type="button"
        onClick={() => navigate('/new')}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-50 py-3 text-[15px] font-semibold text-brand-700 ring-1 ring-brand-600/10"
      >
        <Plus size={16} />
        Добавить объявление
      </button>

      <div className="mt-3.5 space-y-3">
        {loading ? (
          <RowSkeleton count={3} />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={<Building2 size={28} />}
            title="Объявлений ещё нет"
            description="Разместите квартиру, услугу или акцию - это бесплатно и занимает минуту."
            actionLabel="Разместить"
            onAction={() => navigate('/new')}
          />
        ) : (
          entries.map((entry) => {
            const kind = kindOf(entry)
            const busy = busyId === entry.item.id
            return (
              <MyEntryRow
                key={`${entry.kind}-${entry.item.id}`}
                entry={entry}
                onOpen={() => navigate(`/edit/${kind}/${entry.item.id}`)}
                badge={
                  entry.kind === 'apartment' && daysLeft(entry.item.expires_at) !== null ? (
                    <span
                      className={cn(
                        'chip',
                        (daysLeft(entry.item.expires_at) ?? 99) <= 7
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      Снимается через {daysLeft(entry.item.expires_at)} дн.
                    </span>
                  ) : undefined
                }
                stats={<ListingStatsBlock kind={kind} id={entry.item.id} active={entry.item.is_active} onBumped={load} />}
                actions={
                  <>
                    <ActionButton
                      icon={<Pencil size={13} />}
                      label="Изменить"
                      onClick={() => navigate(`/edit/${kind}/${entry.item.id}`)}
                      disabled={busy}
                    />
                    <ActionButton
                      icon={<EyeOff size={13} />}
                      label={entry.item.is_active ? 'Снять' : 'Вернуть'}
                      onClick={() =>
                        void runAction(
                          entry.item.id,
                          () => setListingActive(kind, entry.item.id, !entry.item.is_active),
                          entry.item.is_active ? 'Объявление снято с публикации' : 'Объявление снова активно',
                        )
                      }
                      disabled={busy}
                    />
                    <ActionButton
                      icon={<Trash2 size={13} />}
                      label="Снять"
                      tone="danger"
                      onClick={() => {
                        if (!window.confirm(`Снять «${entry.item.title}» с публикации? Страница останется доступной по ссылке.`)) return
                        void runAction(
                          entry.item.id,
                          () => deleteListing(kind, entry.item.id),
                          'Объявление снято с публикации',
                        )
                      }}
                      disabled={busy}
                    />
                  </>
                }
              />
            )
          })
        )}
      </div>
    </div>
  )
}

function PageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const navigate = useNavigate()
  return (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        onClick={() => navigate('/profile')}
        aria-label="Назад"
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5"
      >
        <ArrowLeft size={18} />
      </button>
      <div>
        <h1 className="text-[20px] font-extrabold leading-tight tracking-tight text-slate-900">{title}</h1>
        <p className="text-[13.5px] text-slate-500">{subtitle}</p>
      </div>
    </div>
  )
}

function ActionButton({
  icon,
  label,
  onClick,
  disabled,
  tone = 'default',
}: {
  icon: React.ReactNode
  label: string
  onClick: () => void
  disabled?: boolean
  tone?: 'default' | 'danger'
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13.5px] font-semibold transition disabled:opacity-50',
        tone === 'danger' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600',
      )}
    >
      {icon}
      {label}
    </button>
  )
}
