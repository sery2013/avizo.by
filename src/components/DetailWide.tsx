import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowUp,
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  ExternalLink,
  Heart,
  Info,
  MapPin,
  TrainFront,
  MessageCircle,
  Pencil,
  Phone,
  Send,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { SafeImage } from './SafeImage'
import { Select } from './Select'
import { RatingStars } from './ui/RatingStars'
import { ReviewsSection } from './ReviewsSection'
import { SafetyTips } from './SafetyTips'
import { MasterWorks } from './MasterWorks'
import { PriceHistoryBlock } from './PriceHistoryBlock'
import { ReportPanel } from './ReportPanel'
import { ShareRow } from './ShareRow'
import { isFlyerSource } from './ListingCards'
import { isStockCover } from './CompactEntryCard'
import { useAuth } from '../hooks/useAuth'
import { bumpListing, deleteListing, fetchSimilarListings, promoteListing } from '../lib/queries'
import { adminGuardStatus } from '../lib/adminGuard'
import { AdminCodeGate } from './AdminCodeGate'
import { fetchPublicSeller, type PublicSeller } from '../lib/phoneVerification'
import { VerifiedBadge } from './VerifiedBadge'
import { PriceList } from './PriceList'
import { RequestSheet } from './RequestSheet'
import { trackEvent } from '../lib/analytics'
import { sendMessage } from '../lib/messages'
import type { FeedEntry } from '../lib/types'
import { categoryLabel, cityIn } from '../lib/constants'
import { listingPath } from '../lib/slug'
import {
  cn,
  emailHref,
  formatDate,
  formatNumber,
  formatPhone,
  formatPrice,
  initials,
  instagramHref,
  isPromoted,
  realPhotos,
  safeExternalUrl,
  telegramHref,
  telHref,
  timeAgo,
  unitLabel,
  viberHref,
  whatsappHref,
} from '../lib/utils'

export interface DetailWideProps {
  entry: FeedEntry
  onClose: () => void
  onAuthRequired: () => void
  onDeleted?: () => void
  isSaved: (type: 'apartment' | 'service' | 'deal', id: string) => boolean
  toggle: (type: 'apartment' | 'service' | 'deal', id: string) => Promise<void>
}

const FEATURES: Array<[RegExp, string]> = [
  [/лоджи|балкон/i, 'Лоджия'],
  [/кладов/i, 'Кладовая'],
  [/метро/i, 'Рядом метро'],
  [/школ/i, 'Школа во дворе'],
  [/детск(ий )?сад/i, 'Детский сад рядом'],
  [/мебел/i, 'Мебель'],
  [/холодильник/i, 'Холодильник'],
  [/стиральн/i, 'Стиральная машина'],
  [/интернет|wi-?fi/i, 'Интернет'],
  [/парков|гараж/i, 'Парковка'],
  [/лифт/i, 'Лифт'],
  [/кондиционер/i, 'Кондиционер'],
  [/животн/i, 'Можно с животными'],
  [/дет(ьми|ей)/i, 'Можно с детьми'],
  [/телевизор/i, 'Телевизор'],
]

function includedFeatures(text: string | null | undefined): string[] {
  if (!text) return []
  const found: string[] = []
  for (const [pattern, label] of FEATURES) {
    if (pattern.test(text) && !found.includes(label)) found.push(label)
  }
  return found.slice(0, 6)
}

interface StatTile {
  value: string
  label: string
}

function statTiles(entry: FeedEntry): StatTile[] {
  if (entry.kind === 'apartment') {
    const item = entry.item
    return [
      { value: item.rooms === 0 ? 'Студия' : item.rooms ? String(item.rooms) : '-', label: 'Комнаты' },
      { value: item.area ? `${item.area} м²` : '-', label: 'Площадь' },
      { value: item.floor ? `${item.floor}${item.total_floors ? ` / ${item.total_floors}` : ''}` : '-', label: 'Этаж' },
      { value: item.property_type === 'house' ? 'Дом' : 'Квартира', label: 'Тип' },
    ]
  }
  if (entry.kind === 'service') {
    const item = entry.item
    return [
      { value: item.experience_years ? `${item.experience_years} лет` : '-', label: 'Опыт' },
      { value: Number(item.rating) > 0 ? Number(item.rating).toFixed(1) : '-', label: 'Оценка' },
      { value: String(item.reviews_count ?? 0), label: 'Отзывы' },
      { value: item.city, label: 'Город' },
    ]
  }
  const item = entry.item
  return [
    { value: item.discount || '-', label: 'Скидка' },
    { value: Number(item.rating) > 0 ? Number(item.rating).toFixed(1) : '-', label: 'Оценка' },
    { value: String(item.reviews_count ?? 0), label: 'Отзывы' },
    { value: item.city, label: 'Город' },
  ]
}

function widePrice(entry: FeedEntry): { amount: string; unit: string } {
  if (entry.kind === 'apartment') {
    const unit = entry.item.price_unit === 'month' ? 'BYN/мес' : entry.item.price_unit === 'day' ? 'BYN/сутки' : 'BYN'
    return { amount: formatNumber(entry.item.price), unit }
  }
  if (entry.kind === 'service') {
    if (entry.item.price_from === null) return { amount: 'Договорная', unit: '' }
    const unit = unitLabel(entry.item.price_unit)
    return { amount: `от ${formatNumber(entry.item.price_from)}`, unit: unit ? `BYN/${unit}` : 'BYN' }
  }
  return { amount: entry.item.place_name || 'Акция', unit: entry.item.discount && !isFlyerSource(entry.item.source) ? entry.item.discount : '' }
}

export function DetailWide({ entry, onClose, onAuthRequired, onDeleted, isSaved, toggle }: DetailWideProps) {
  const item = entry.item
  const type = entry.kind === 'apartment' ? 'apartment' : entry.kind === 'service' ? 'service' : 'deal'
  const photos = useMemo(() => realPhotos(item.photos).filter((url) => !isStockCover(url)), [item.photos])
  const saved = isSaved(type, item.id)
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()

  const [index, setIndex] = useState(0)
  const [seller, setSeller] = useState<PublicSeller | null>(null)
  const [similar, setSimilar] = useState<FeedEntry[]>([])
  const [contactsOpen, setContactsOpen] = useState(false)
  const [phoneCopied, setPhoneCopied] = useState(false)
  const [messageOpen, setMessageOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [messageText, setMessageText] = useState('')
  const [messageState, setMessageState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [promoted, setPromoted] = useState(isPromoted(item))
  const [promoteBusy, setPromoteBusy] = useState(false)
  const [promoteNote, setPromoteNote] = useState<string | null>(null)
  const [guardVerified, setGuardVerified] = useState<boolean | null>(null)
  const [bumpedAt, setBumpedAt] = useState<string | null>(item.bumped_at ?? null)
  const [bumpBusy, setBumpBusy] = useState(false)
  const [bumpNote, setBumpNote] = useState<string | null>(null)
  const [deleteStep, setDeleteStep] = useState<'idle' | 'confirm' | 'busy'>('idle')
  const [deleteNote, setDeleteNote] = useState<string | null>(null)

  const archived = !item.is_active
  const isOwner = Boolean(item.owner_id) && item.owner_id === user?.id
  const canManage = isAdmin || isOwner
  const canBump = isAdmin

  useEffect(() => {
    if (!isAdmin) return
    let alive = true
    adminGuardStatus()
      .then((status) => {
        if (alive) setGuardVerified(status.verified)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [isAdmin])
  const canMessage = Boolean(item.owner_id) && !item.source && item.owner_id !== user?.id
  const canRequest = canMessage && !archived

  const phoneTel = telHref(item.contact_phone)
  const telegramLink = telegramHref(item.contact_telegram)
  const viberLink = viberHref(item.contact_viber || item.contact_phone)
  const instagramLink = instagramHref(item.contact_instagram)
  const emailLink = emailHref(item.contact_email)
  const whatsappLink = whatsappHref(item.contact_whatsapp || item.contact_phone)
  const hasContacts = !archived && Boolean(phoneTel || telegramLink || viberLink || instagramLink || emailLink || whatsappLink)

  useEffect(() => {
    setIndex(0)
    setContactsOpen(false)
    setMessageOpen(false)
  }, [item.id])

  useEffect(() => {
    if (!item.owner_id || item.owner_id === user?.id) {
      setSeller(null)
      return
    }
    let active = true
    fetchPublicSeller(item.owner_id)
      .then((profile) => {
        if (active) setSeller(profile)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [item.owner_id, user?.id])

  useEffect(() => {
    let active = true
    fetchSimilarListings(entry.kind === 'apartment' ? 'apartment' : entry.kind === 'deal' ? 'deal' : 'service', item.city, item.id, 3)
      .then((items) => {
        if (active) setSimilar(items)
      })
      .catch(() => {
        if (active) setSimilar([])
      })
    return () => {
      active = false
    }
  }, [entry.kind, item.city, item.id])

  useEffect(() => {
    trackEvent('listing_view', { kind: type, id: item.id, city: item.city })
  }, [type, item.id, item.city])

  const copyPhone = async () => {
    const value = formatPhone(item.contact_phone)
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setPhoneCopied(true)
      window.setTimeout(() => setPhoneCopied(false), 2000)
    } catch {
      window.prompt('Скопируйте номер', value)
    }
  }

  const revealContacts = () => {
    setContactsOpen(true)
    trackEvent('contact_reveal', { kind: type, id: item.id, city: item.city })
  }

  const applyBump = async () => {
    setBumpBusy(true)
    setBumpNote(null)
    try {
      await bumpListing(type, item.id)
      setBumpedAt(new Date().toISOString())
      setBumpNote('Объявление поднято в ленте')
    } catch (error) {
      setBumpNote(error instanceof Error ? error.message : 'Не удалось поднять объявление')
    } finally {
      setBumpBusy(false)
    }
  }

  const removeListing = async () => {
    setDeleteStep('busy')
    setDeleteNote(null)
    try {
      await deleteListing(type, item.id)
      if (onDeleted) onDeleted()
      else onClose()
    } catch (error) {
      setDeleteNote(error instanceof Error ? error.message : 'Не удалось снять объявление')
      setDeleteStep('idle')
    }
  }

  const applyPromotion = async (days: number) => {
    setPromoteBusy(true)
    setPromoteNote(null)
    try {
      await promoteListing(type, item.id, days)
      setPromoted(days > 0)
      setPromoteNote(days > 0 ? 'Закреплено в топе' : 'Закреп снят')
    } catch (error) {
      setPromoteNote(error instanceof Error ? error.message : 'Не удалось изменить закреп')
    } finally {
      setPromoteBusy(false)
    }
  }

  const submitMessage = async () => {
    if (!messageText.trim()) return
    if (!user) {
      setMessageOpen(false)
      onAuthRequired()
      return
    }
    setMessageState('sending')
    const result = await sendMessage({ kind: type, id: item.id, title: item.title, toUser: item.owner_id, body: messageText })
    if (result.error === 'auth') {
      setMessageState('idle')
      setMessageOpen(false)
      onAuthRequired()
      return
    }
    if (result.error) {
      setMessageState('error')
      return
    }
    setMessageState('sent')
    setMessageText('')
  }

  const flyer = entry.kind === 'deal' && isFlyerSource(entry.item.source)
  const price = widePrice(entry)
  const tiles = statTiles(entry)
  const features = entry.kind === 'apartment' ? includedFeatures(item.description) : []
  const tab = entry.kind === 'service' ? (entry.item.section === 'repair' ? 'masters' : 'services') : 'deals'
  const shareUrl = typeof window === 'undefined' ? '' : `${window.location.origin}${listingPath(entry.kind, item.id, item.title)}`
  const sellerName = seller?.name || item.contact_name || 'Частное лицо'
  const sellerSince = seller?.member_since ? new Date(seller.member_since).getFullYear() : null
  const sellerRating = seller?.rating ?? (entry.kind === 'service' || entry.kind === 'deal' ? Number(entry.item.rating) : 0)
  const sellerReviews = seller?.reviews_count ?? (entry.kind === 'service' || entry.kind === 'deal' ? entry.item.reviews_count : 0)

  const photo = photos[index] ?? photos[0]
  const sellerInner = (
    <>
      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-[16px] font-bold text-white">
        {seller?.avatar_url ? (
          <img src={seller.avatar_url} alt={sellerName} className="h-11 w-11 object-cover" />
        ) : (
          initials(sellerName, '')
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[15.5px] font-bold text-slate-900">
          <span className="truncate">{sellerName}</span>
          {seller?.phone_verified && <VerifiedBadge />}
        </span>
        <span className="block truncate text-[13.5px] text-slate-500">
          {sellerSince ? `на Avizo с ${sellerSince}` : seller ? 'Проверенный продавец' : 'Частное лицо'}
        </span>
      </span>
    </>
  )


  return (
    <div className="bg-white lg:grid lg:grid-cols-[minmax(0,46%)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:p-4">
      <div className="flex flex-col lg:sticky lg:top-[84px] lg:self-start">
        <div
          className={cn(
            'relative h-[300px] overflow-hidden sm:h-[420px] lg:h-[calc(100vh-200px)] lg:max-h-[720px] lg:rounded-2xl',
            flyer ? 'bg-white ring-1 ring-slate-100' : 'bg-slate-100',
          )}
        >
          {photo ? (
            <SafeImage
              src={photo}
              alt={`${item.title} - фото ${index + 1}`}
              variant="detail"
              className={cn('h-full w-full', flyer ? 'object-contain' : 'object-cover')}
              fallbackLabel="Фото недоступно"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-50 via-brand-50 to-slate-100 text-slate-400">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
                <Tag size={24} />
              </span>
              <p className="max-w-[260px] text-center text-[15px] font-semibold text-slate-500">{item.title}</p>
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {isPromoted(item) && (
              <span className="vip-badge">
                <Sparkles size={11} />
                Рекомендуем
              </span>
            )}
            {entry.kind === 'apartment' && entry.item.is_owner && (
              <span className="owner-badge">
                <BadgeCheck size={11} />
                Собственник
              </span>
            )}
            {entry.kind === 'service' && (
              <span className="chip bg-white/90 text-brand-700">{categoryLabel(tab, entry.item.category)}</span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-slate-600 shadow-sm backdrop-blur transition hover:bg-white active:scale-95 lg:hidden"
          >
            <X size={18} />
          </button>

          {photos.length > 1 && (
            <>
              {index > 0 && (
                <button
                  type="button"
                  aria-label="Предыдущее фото"
                  onClick={() => setIndex((value) => value - 1)}
                  className="absolute left-2.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-slate-700 shadow-sm backdrop-blur transition hover:bg-white"
                >
                  <ChevronLeft size={20} />
                </button>
              )}
              {index < photos.length - 1 && (
                <button
                  type="button"
                  aria-label="Следующее фото"
                  onClick={() => setIndex((value) => value + 1)}
                  className="absolute right-2.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-slate-700 shadow-sm backdrop-blur transition hover:bg-white"
                >
                  <ChevronRight size={20} />
                </button>
              )}
              <span className="absolute bottom-3 right-3 rounded-full bg-slate-900/50 px-2.5 py-1 text-[13px] font-semibold text-white backdrop-blur">
                {index + 1} / {photos.length}
              </span>
            </>
          )}
        </div>

        {photos.length > 1 && (
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1 lg:mt-3">
            {photos.map((url, photoIndex) => (
              <button
                key={url + photoIndex}
                type="button"
                onClick={() => setIndex(photoIndex)}
                aria-label={`Фото ${photoIndex + 1}`}
                className={cn(
                  'h-[62px] w-[86px] shrink-0 overflow-hidden rounded-xl ring-2 transition lg:h-[68px] lg:w-[96px]',
                  photoIndex === index ? 'ring-brand-500' : 'ring-transparent hover:ring-slate-200',
                )}
              >
                <SafeImage src={url} alt="" className="h-full w-full object-cover" fallback={<span className="block h-full w-full bg-slate-100" />} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-5 pb-8 pt-5 lg:px-2 lg:pt-1">
        <div className="flex items-start justify-between gap-3">
          <p className="flex flex-wrap items-center gap-1.5 text-[14.5px] font-medium text-slate-500">
            <MapPin size={14} className="text-brand-500" />
            {item.city}
            <span className="text-slate-300">·</span>
            {timeAgo(item.created_at)}
            {entry.kind === 'deal' && entry.item.valid_until && (
              <>
                <span className="text-slate-300">·</span>
                до {formatDate(entry.item.valid_until)}
              </>
            )}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 lg:grid"
          >
            <X size={18} />
          </button>
        </div>

        <h1 className="mt-2 text-[25px] font-extrabold leading-tight tracking-tight text-slate-900 lg:text-[28px]">
          {item.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-end gap-2">
          <span className="text-[32px] font-extrabold leading-none tracking-tight text-brand-600 lg:text-[36px]">
            {price.amount}
          </span>
          {price.unit && <span className="pb-1 text-[17px] font-bold text-slate-700">{price.unit}</span>}
          {entry.kind === 'apartment' && entry.item.price_unit === 'month' && (
            <span className="pb-1 text-[14px] text-slate-400">без коммунальных</span>
          )}
        </div>

        {archived && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[14.5px] leading-snug text-amber-900 ring-1 ring-amber-200/70">
            <Info size={15} className="mt-0.5 shrink-0" />
            <span>
              Объявление снято с публикации{item.archived_at ? ` ${timeAgo(item.archived_at)}` : ''}. Контакты скрыты.
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-xl bg-white px-2 py-2.5 text-center ring-1 ring-slate-200">
              <p className="truncate text-[17px] font-bold text-slate-900">{tile.value}</p>
              <p className="mt-0.5 text-[12.5px] uppercase tracking-wide text-slate-400">{tile.label}</p>
            </div>
          ))}
        </div>

        {item.description && (
          <section className="mt-5">
            <h2 className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-slate-400">Описание</h2>
            <p className="mt-2 whitespace-pre-line text-[15.5px] leading-relaxed text-slate-600">{item.description}</p>
          </section>
        )}

        {entry.kind === 'service' && (entry.item.price_list?.length ?? 0) > 0 && (
          <section className="mt-5">
            <h2 className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-slate-400">Прайс-лист</h2>
            <div className="mt-2 rounded-2xl bg-white px-3.5 py-1 ring-1 ring-slate-200">
              <PriceList rows={entry.item.price_list ?? []} />
            </div>
          </section>
        )}

        {features.length > 0 && (
          <section className="mt-5">
            <h2 className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-slate-400">Что включено</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {features.map((feature) => (
                <span
                  key={feature}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[14px] font-semibold text-emerald-700 ring-1 ring-emerald-100"
                >
                  <Check size={12} strokeWidth={3} />
                  {feature}
                </span>
              ))}
            </div>
          </section>
        )}

        <PriceHistoryBlock entry={entry} />

        {(entry.kind === 'service' || entry.kind === 'deal') && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
            <RatingStars value={Number(entry.item.rating)} size={15} showValue />
            <span className="text-[14px] text-slate-500">
              {entry.item.reviews_count > 0 ? `${entry.item.reviews_count} отзывов` : 'Ещё нет отзывов'}
            </span>
          </div>
        )}

        <section className="mt-4 space-y-1.5">
          {item.address && (
            <div className="flex items-start gap-2 text-[15px] text-slate-600">
              <MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" />
              <span>
                {item.city}, {item.address}
              </span>
            </div>
          )}
          {entry.kind === 'apartment' && entry.item.metro_station && entry.item.metro_minutes ? (
            <div className="flex items-center gap-2 text-[15px] text-emerald-700">
              <TrainFront size={15} className="shrink-0" />
              <span>
                {entry.item.metro_minutes} мин пешком до метро {entry.item.metro_station}
              </span>
            </div>
          ) : null}
          <div className="flex items-center gap-2 text-[15px] text-slate-600">
            <CalendarDays size={15} className="shrink-0 text-slate-400" />
            <span>Опубликовано {formatDate(item.created_at)}</span>
          </div>
        </section>

        {entry.kind === 'deal' && entry.item.website_url && safeExternalUrl(entry.item.website_url) && (
          <a
            href={safeExternalUrl(entry.item.website_url) ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[15px] font-semibold text-brand-700 ring-1 ring-slate-200 transition active:scale-[.98]"
          >
            Сайт заведения
            <ExternalLink size={13} className="text-slate-400" />
          </a>
        )}

        {entry.kind === 'service' && entry.item.section === 'repair' && <MasterWorks serviceId={item.id} />}

        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-emerald-50/80 p-3 ring-1 ring-emerald-100">
          {seller ? (
            <button
              type="button"
              onClick={() => navigate(`/seller/${seller.id}/`)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              {sellerInner}
            </button>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-3">{sellerInner}</div>
          )}
          {sellerReviews > 0 && (
            <span className="flex shrink-0 items-center gap-1 text-[14px] font-bold text-slate-700">
              <Star size={13} className="text-amber-400" fill="currentColor" />
              {Number(sellerRating).toFixed(1)}
              <span className="font-medium text-slate-400">({sellerReviews})</span>
            </span>
          )}
        </div>

        {flyer && (
          <a
            href={photos[0]}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-3 text-[15.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
          >
            Открыть листовку в полном размере
          </a>
        )}

        {!archived && (hasContacts || canRequest) && (
          <div className="mt-4">
            {!contactsOpen ? (
              <div className="space-y-2">
                {canRequest && (
                  <button
                    type="button"
                    onClick={() => setRequestOpen(true)}
                    className="btn-primary w-full py-3"
                  >
                    <ClipboardList size={16} />
                    Оставить заявку
                  </button>
                )}
              {hasContacts && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={revealContacts}
                  className={
                    canRequest
                      ? 'flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-[15.5px] font-semibold text-slate-700 ring-1 ring-slate-200 transition active:scale-[.98]'
                      : 'btn-primary flex-1 py-3'
                  }
                >
                  <Phone size={16} />
                  Показать телефон
                </button>
                <button
                  type="button"
                  aria-label={saved ? 'Убрать из избранного' : 'В избранное'}
                  onClick={() => void toggle(type, item.id)}
                  className={cn(
                    'grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 transition active:scale-95',
                    saved ? 'bg-rose-50 text-rose-500 ring-rose-200' : 'bg-white text-slate-500 ring-slate-200',
                  )}
                >
                  <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
                </button>
                {canMessage && (
                  <button
                    type="button"
                    aria-label="Написать сообщение"
                    onClick={() => setMessageOpen(true)}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-slate-500 ring-1 ring-slate-200 transition active:scale-95"
                  >
                    <MessageCircle size={18} />
                  </button>
                )}
              </div>
              )}
              </div>
            ) : (
              <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
                <div className="flex items-center justify-between gap-3">
                  {phoneTel ? (
                    <a href={phoneTel} className="text-[19px] font-extrabold tabular-nums text-slate-900">
                      {formatPhone(item.contact_phone)}
                    </a>
                  ) : (
                    <span className="text-[15px] font-semibold text-slate-500">Контакты в мессенджерах</span>
                  )}
                  {phoneTel && (
                    <button
                      type="button"
                      onClick={() => void copyPhone()}
                      className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[14px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 transition active:scale-[.98]"
                    >
                      {phoneCopied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                      {phoneCopied ? 'Скопирован' : 'Копировать'}
                    </button>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {phoneTel && (
                    <a
                      href={phoneTel}
                      onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2.5 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                    >
                      <Phone size={14} />
                      Позвонить
                    </a>
                  )}
                  {telegramLink && (
                    <a
                      href={telegramLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2.5 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                    >
                      <Send size={14} />
                      Telegram
                    </a>
                  )}
                  {viberLink && (
                    <a
                      href={viberLink}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2.5 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                    >
                      <MessageCircle size={14} />
                      Viber
                    </a>
                  )}
                  {whatsappLink && (
                    <a
                      href={whatsappLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                    >
                      <MessageCircle size={14} />
                      WhatsApp
                    </a>
                  )}
                  {instagramLink && (
                    <a
                      href={instagramLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-fuchsia-500 to-rose-500 px-3 py-2.5 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                    >
                      Instagram
                    </a>
                  )}
                  {emailLink && (
                    <a
                      href={emailLink}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-700 px-3 py-2.5 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                    >
                      Email
                    </a>
                  )}
                </div>
                {item.contact_name && <p className="mt-2 text-[13.5px] text-slate-500">{item.contact_name}</p>}
              </div>
            )}
          </div>
        )}

        {!archived && !hasContacts && !canRequest && (
          <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3 text-[15px] text-slate-500">
            Автор не указал контакты. Попробуйте написать позже.
          </p>
        )}

        {canRequest && (
          <RequestSheet
            open={requestOpen}
            onClose={() => setRequestOpen(false)}
            kind={type}
            listingId={item.id}
            listingTitle={item.title}
            ownerId={item.owner_id ?? ''}
            priceList={entry.kind === 'service' ? entry.item.price_list ?? [] : []}
          />
        )}

        {canMessage && messageOpen && (
          <div className="mt-3 rounded-xl bg-slate-50 p-3">
            <textarea
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Здравствуйте! Объявление ещё актуально?"
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-[15.5px] text-slate-700 outline-none focus:border-brand-400"
            />
            {messageState === 'error' && <p className="mt-1.5 text-[14px] text-rose-600">Не удалось отправить. Попробуйте ещё раз.</p>}
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => void submitMessage()}
                disabled={messageState === 'sending' || !messageText.trim()}
                className="btn-primary flex-1 py-2.5 text-[15px] disabled:opacity-60"
              >
                {messageState === 'sending' ? 'Отправляем…' : 'Отправить'}
              </button>
              <button
                type="button"
                onClick={() => setMessageOpen(false)}
                className="rounded-xl bg-white px-4 py-2.5 text-[15px] font-semibold text-slate-500 ring-1 ring-slate-200"
              >
                Отмена
              </button>
            </div>
          </div>
        )}
        {messageState === 'sent' && (
          <p className="mt-2 text-[14.5px] text-emerald-600">Сообщение отправлено. Автор увидит его в разделе «Сообщения».</p>
        )}

        {canManage && (
          <section className="mt-5 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <p className="flex items-center gap-1.5 text-[14.5px] font-bold text-slate-700">
              <BadgeCheck size={13} className="text-slate-400" />
              {isAdmin ? 'Админ: управление объявлением' : 'Это ваше объявление'}
            </p>
            {deleteStep === 'confirm' ? (
              <div className="mt-2 rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200">
                <p className="text-[14.5px] font-semibold text-rose-800">Снять «{item.title}» с публикации?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void removeListing()}
                    className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <Trash2 size={13} />
                    Да, снять
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteStep('idle')}
                    className="rounded-lg bg-white px-3 py-2 text-[14.5px] font-semibold text-slate-600 ring-1 ring-slate-200"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/edit/${type}/${item.id}`)}
                  className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[14.5px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition active:scale-[.98]"
                >
                  <Pencil size={13} />
                  Изменить
                </button>
                <button
                  type="button"
                  disabled={deleteStep === 'busy'}
                  onClick={() => setDeleteStep('confirm')}
                  className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[14.5px] font-semibold text-rose-600 shadow-sm ring-1 ring-rose-200 transition active:scale-[.98] disabled:opacity-60"
                >
                  <Trash2 size={13} />
                  {deleteStep === 'busy' ? 'Снимаем…' : 'Снять с публикации'}
                </button>
              </div>
            )}
            {deleteNote && <p className="mt-1.5 text-[13.5px] text-rose-700">{deleteNote}</p>}
          </section>
        )}

        {canBump && (
          <section className="manage-promo mt-3 rounded-2xl bg-amber-50/70 p-3 ring-1 ring-amber-200">
            <p className="flex items-center gap-1.5 text-[14.5px] font-bold text-amber-800">
              <Sparkles size={13} />
              Админ: закрепление и поднятие
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bumpBusy}
                onClick={() => void applyBump()}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[.98] disabled:opacity-60"
              >
                <ArrowUp size={13} />
                {bumpBusy ? 'Поднимаем…' : 'Поднять в топ ленты'}
              </button>
              {bumpedAt && <span className="text-[13.5px] text-amber-700">поднято {timeAgo(bumpedAt)}</span>}
            </div>
            {bumpNote && <p className="mt-1.5 text-[13.5px] text-amber-800">{bumpNote}</p>}
            {guardVerified === false && (
              <AdminCodeGate
                onVerified={() => {
                  setGuardVerified(true)
                  setPromoteNote('Вход подтверждён - нажмите «Снять закреп» или «Поднять в топ» ещё раз')
                }}
              />
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-amber-200/70 pt-2">
              <Select
                disabled={promoteBusy}
                value=""
                placeholder="Закрепить на…"
                onChange={(value) => {
                  const days = Number(value)
                  if (days) void applyPromotion(days)
                }}
                options={[7, 14, 30, 60, 90, 180, 365].map((days) => ({
                  value: String(days),
                  label: days === 365 ? '1 год' : `${days} дней`,
                }))}
                className="rounded-lg bg-white px-2.5 py-2 text-[14.5px] font-semibold text-slate-700 ring-1 ring-amber-200"
              />
              {promoted && (
                <button
                  type="button"
                  disabled={promoteBusy}
                  onClick={() => void applyPromotion(0)}
                  className="rounded-lg bg-white px-2.5 py-2 text-[14.5px] font-semibold text-slate-600 ring-1 ring-slate-200"
                >
                  Снять закреп
                </button>
              )}
              {promoted && <span className="text-[13.5px] text-amber-700">сейчас в топе</span>}
            </div>
            {promoteNote && <p className="mt-1.5 text-[13.5px] text-amber-800">{promoteNote}</p>}
          </section>
        )}

        {entry.kind === 'apartment' ? (
          <section className="mt-5">
            <h2 className="text-[17px] font-bold text-slate-900">Отзывы и оценки</h2>
            <div className="mt-2 rounded-xl bg-slate-50 px-3.5 py-3 text-[14px] leading-relaxed text-slate-500">
              Отзыв можно оставить после переписки с продавцом. Нажмите «Написать» в карточке объявления и задайте вопрос -
              форма откроется после ответа.
            </div>
            <div className="mt-2 rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-[14.5px] text-slate-400">
              Отзывов пока нет - станьте первым
            </div>
          </section>
        ) : (
          <ReviewsSection
            itemType={entry.kind === 'service' ? 'service' : 'deal'}
            itemId={item.id}
            ownerId={item.owner_id}
            onAuthRequired={onAuthRequired}
          />
        )}

        {similar.length > 0 && (
          <section className="mt-5">
            <h2 className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Похожие рядом в {cityIn(item.city)}
            </h2>
            <div className="mt-2 space-y-2">
              {similar.map((entryItem) => {
                const cover = realPhotos(entryItem.item.photos)[0]
                const itemPrice =
                  entryItem.kind === 'apartment'
                    ? formatPrice(entryItem.item.price, unitLabel(entryItem.item.price_unit))
                    : entryItem.kind === 'service'
                      ? entryItem.item.price_from !== null
                        ? `от ${formatPrice(entryItem.item.price_from, unitLabel(entryItem.item.price_unit))}`
                        : 'Договорная'
                      : entryItem.item.discount || 'Акция'
                return (
                  <button
                    key={`${entryItem.kind}-${entryItem.item.id}`}
                    type="button"
                    onClick={() => navigate(listingPath(entryItem.kind, entryItem.item.id, entryItem.item.title))}
                    className="flex w-full items-center gap-3 rounded-xl bg-slate-50 p-2 text-left ring-1 ring-slate-200/70 transition hover:bg-slate-100"
                  >
                    <span className="h-[52px] w-[64px] shrink-0 overflow-hidden rounded-lg bg-slate-200">
                      {cover ? (
                        <SafeImage src={cover} alt="" className="h-full w-full object-cover" fallback={<span className="block h-full w-full bg-slate-200" />} />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold text-slate-900">{itemPrice}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-slate-500">
                        {entryItem.item.title}
                      </span>
                    </span>
                    <ChevronRight size={15} className="shrink-0 text-slate-400" />
                  </button>
                )
              })}
            </div>
          </section>
        )}

        <section className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-[14px] font-semibold uppercase tracking-wide text-slate-400">
            <Info size={13} />
            Важно знать
          </p>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-500">
            Avizo BY - доска объявлений. Администрация не участвует в сделках и не несёт ответственности за качество
            товаров и услуг, достоверность описаний, оплату и другие последствия покупок. Проверяйте продавца, документы
            и товар, договаривайтесь напрямую.
          </p>
        </section>

        <SafetyTips />

        <ReportPanel
          itemType={entry.kind === 'service' ? 'service' : entry.kind === 'deal' ? 'deal' : 'apartment'}
          itemId={item.id}
          onAuthRequired={onAuthRequired}
        />

        <div className="mt-2">
          <ShareRow title={item.title} url={shareUrl} />
        </div>

      </div>
    </div>
  )
}
