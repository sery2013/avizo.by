import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BadgeCheck,
  BellRing,
  Bookmark,
  Building2,
  Camera,
  ChevronRight,
  EyeOff,
  Heart,
  Loader2,
  LogOut,
  MailWarning,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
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
import { usePriceDrops, type PriceKind } from '../lib/priceHistory'

const DROPS_SEEN_KEY = 'avizo-drops-seen'

function maskPhone(phone: string): string {
  const local = phone.replace(/\D/g, '').slice(-9)
  return `+375 (${local.slice(0, 2)}) ${local.slice(2, 5)}-••-${local.slice(7)}`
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
            <h1 className="mt-4 text-[21px] font-extrabold leading-tight tracking-tight">
              Войдите в Avizo BY
            </h1>
            <p className="mt-1.5 max-w-[290px] text-[13px] leading-relaxed text-white/80">
              Сохраняйте объявления, размещайте свои и оставляйте отзывы мастерам и заведениям.
            </p>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-[14px] font-semibold text-brand-700 shadow-sm transition active:scale-[.99]"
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
            <span className="flex items-center gap-2.5 text-[14px] font-semibold text-slate-700">
              <Bookmark size={18} className="text-brand-600" />
              Избранное
            </span>
            <span className="flex items-center gap-1 text-[12.5px] text-slate-400">
              {bookmarksCount}
              <ChevronRight size={16} />
            </span>
          </button>
        </div>

        <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pt-4 lg:px-6">
      <div className="card p-4">
        <div className="flex items-center gap-3.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              aria-label="Загрузить аватар"
              className="group relative block h-16 w-16 overflow-hidden rounded-full ring-4 ring-brand-50"
            >
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt={displayName} className="h-16 w-16 rounded-full object-cover" />
              ) : (
                <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-indigo-600 text-[19px] font-bold text-white">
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
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-extrabold tracking-tight text-slate-900">{displayName}</h1>
            <p className="truncate text-[12.5px] text-slate-500">{profile?.email || user.email}</p>
            <span
              className={cn(
                'mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
                emailConfirmed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700',
              )}
            >
              {emailConfirmed ? <BadgeCheck size={11} /> : <MailWarning size={11} />}
              {emailConfirmed ? 'Почта подтверждена' : 'Почта не подтверждена'}
            </span>
            {isAdmin && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                <ShieldCheck size={11} />
                Администратор
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center">
            <p className="text-[18px] font-extrabold text-slate-900">{myCount ?? '-'}</p>
            <p className="text-[11px] text-slate-500">мои объявления</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-center">
            <p className="text-[18px] font-extrabold text-slate-900">{bookmarksCount}</p>
            <p className="text-[11px] text-slate-500">в избранном</p>
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-900/5">
        {!nameOpen ? (
          <button
            type="button"
            onClick={() => {
              setNameDraft(displayName === 'Пользователь' ? '' : displayName)
              setNameOpen(true)
            }}
            className="flex w-full items-center gap-3 text-left"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-500">
              <UserIcon size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-medium text-slate-400">Ваше имя в объявлениях и переписке</span>
              <span className="block truncate text-[14px] font-semibold text-slate-900">{displayName}</span>
            </span>
            <Pencil size={15} className="shrink-0 text-slate-400" />
          </button>
        ) : (
          <div>
            <label className="block text-[11.5px] font-medium text-slate-400">Ваше имя</label>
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
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[14px] font-semibold text-slate-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            />
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => void saveName()}
                disabled={nameBusy}
                className="btn-primary flex-1 px-4 py-2 text-[13px]"
              >
                {nameBusy ? 'Сохраняем…' : 'Сохранить'}
              </button>
              <button
                type="button"
                onClick={() => setNameOpen(false)}
                className="rounded-xl bg-slate-100 px-4 py-2 text-[13px] font-semibold text-slate-600"
              >
                Отмена
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Это имя увидят те, кому вы пишете, и кто пишет вам.
            </p>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => navigate('/new')}
        className="mt-3.5 flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-brand-600 to-indigo-600 p-4 text-left text-white shadow-lg shadow-brand-600/20 transition active:scale-[.99]"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/15 backdrop-blur">
          <Plus size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-bold">Разместить объявление</span>
          <span className="block text-[11.5px] text-white/75">Квартира, услуга, мастер или акция</span>
        </span>
        <ChevronRight size={18} className="text-white/70" />
      </button>

      <div className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-900/5">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'grid h-9 w-9 shrink-0 place-items-center rounded-xl',
              profile?.phone_verified_at ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-500',
            )}
          >
            {profile?.phone_verified_at ? <BadgeCheck size={17} /> : <Phone size={17} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold text-slate-900">Номер телефона</p>
            {profile?.phone_verified_at ? (
              <p className="mt-0.5 truncate text-[11.5px] font-medium text-emerald-700">
                Подтверждён{profile.phone ? ` · ${maskPhone(profile.phone)}` : ''}
              </p>
            ) : (
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">
                Подтвердите номер - появится зелёная галочка и больше откликов
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setVerifyOpen(true)}
            className="shrink-0 rounded-lg bg-brand-50 px-3 py-1.5 text-[12px] font-semibold text-brand-700"
          >
            {profile?.phone_verified_at ? 'Изменить' : 'Подтвердить'}
          </button>
        </div>
        <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] leading-relaxed text-slate-400">
          1. Введите номер · 2. Код придёт в Telegram · 3. Введите 4 цифры
        </p>
      </div>

      <div className="mt-3.5 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
        <MenuRow
          icon={<Building2 size={18} />}
          label="Мои объявления"
          value={myCount ?? undefined}
          onClick={() => navigate('/profile/listings')}
        />
        <MenuRow
          icon={<Heart size={18} />}
          label="Избранное"
          hint={dropCount > 0 ? `${dropCount} ${plural(dropCount, 'объявление', 'объявления', 'объявлений')} подешевело` : 'Сохранённые объявления'}
          value={bookmarksCount}
          accent={dropCount > 0}
          onClick={() => navigate('/profile/bookmarks')}
        />
        <MenuRow
          icon={<BellRing size={18} />}
          label="Мои подборки"
          hint="Уведомления о новых объявлениях"
          value={savedNewCount > 0 ? savedNewCount : savedSearches.length || undefined}
          accent={savedNewCount > 0}
          onClick={() => navigate('/profile/searches')}
        />
        <MenuRow
          icon={<MessageSquare size={18} />}
          label="Сообщения"
          hint="Переписка по объявлениям"
          value={unreadMessages || undefined}
          accent={unreadMessages > 0}
          onClick={() => navigate('/profile/messages')}
        />
        {isAdmin && (
          <MenuRow
            icon={<ShieldCheck size={18} />}
            label="Админ-панель"
            hint="Реклама, VIP, аналитика"
            onClick={() => navigate('/admin')}
          />
        )}
      </div>

      <div className="mt-3.5 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-900/5">
        <p className="text-[13.5px] font-semibold text-slate-800">Оформление</p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">
          Тёмная тема меньше утомляет глаза вечером. «Как в телефоне» - включается сама вместе с системной настройкой.
        </p>
        <div className="mt-2.5">
          <ThemeToggle />
        </div>
      </div>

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
        className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-[13.5px] font-semibold text-rose-500 shadow-sm ring-1 ring-slate-900/5 transition active:scale-[.99]"
      >
        <LogOut size={17} />
        Выйти
      </button>

      <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-400">
        Avizo BY · объявления публикуют пользователи
        <br />
        Мы не берём комиссию за просмотры
      </p>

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
        <p className="text-[13.5px] font-semibold text-slate-800">{title}</p>
        <p className="text-[11.5px] leading-snug text-slate-500">{text}</p>
      </div>
    </div>
  )
}

function MenuRow({
  icon,
  label,
  value,
  hint,
  accent,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  value?: number
  hint?: string
  accent?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b border-slate-50 px-4 py-3.5 text-left transition last:border-b-0 hover:bg-slate-50/70"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-600">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold text-slate-800">{label}</span>
        {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
      </span>
      {value !== undefined && (
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[11px] font-semibold',
            accent ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-500',
          )}
        >
          {value}
        </span>
      )}
      <ChevronRight size={16} className="text-slate-300" />
    </button>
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
              <p className="text-[13.5px] font-semibold text-emerald-800">
                {freshDrops > 0 ? 'Новые снижения цены' : 'Цены снизились'}
              </p>
              <p className="mt-0.5 text-[11.5px] text-emerald-700/80">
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
                className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/15"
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
                  onClick={() => navigate(`/listing/${entry.kind}/${entry.item.id}`)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-semibold text-slate-800">
                      {entry.item.title}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-slate-500">
                      <span className="line-through">{formatNumber(drop.from)}</span>
                      <span className="text-slate-300">→</span>
                      <span className="font-semibold text-slate-700">{formatNumber(drop.to)} BYN</span>
                      {isFresh && (
                        <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-white">
                          новое
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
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
              'shrink-0 rounded-full px-3.5 py-2 text-[12.5px] font-semibold transition',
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
                onOpen={() => navigate(`/listing/${entry.kind}/${entry.item.id}`)}
                badge={
                  drops[`${entry.kind}:${entry.item.id}`] ? (
                    <span className="chip bg-emerald-50 text-emerald-700">
                      Цена снизилась на {formatNumber(drops[`${entry.kind}:${entry.item.id}`]!.diff)} BYN
                    </span>
                  ) : undefined
                }
                actions={
                  <button
                    type="button"
                    onClick={() => navigate(`/listing/${entry.kind}/${entry.item.id}`)}
                    className="btn-ghost px-3 py-2 text-[12px]"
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
        <p className="text-[14px] font-semibold text-slate-800">Войдите, чтобы управлять объявлениями</p>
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
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-50 py-3 text-[13px] font-semibold text-brand-700 ring-1 ring-brand-600/10"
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
        <h1 className="text-[18px] font-extrabold leading-tight tracking-tight text-slate-900">{title}</h1>
        <p className="text-[11.5px] text-slate-500">{subtitle}</p>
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
        'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition disabled:opacity-50',
        tone === 'danger' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600',
      )}
    >
      {icon}
      {label}
    </button>
  )
}
