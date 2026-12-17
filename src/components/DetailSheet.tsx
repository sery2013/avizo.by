import { isStockCover } from './CompactEntryCard'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowUp,
  BadgeCheck,
  Check,
  Building2,
  Copy,
  Eye,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Heart,
  Info,
  Instagram,
  Mail,
  ExternalLink,
  MapPin,
  Maximize2,
  MessageCircle,
  Pencil,
  Phone,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Wrench,
} from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { SafeImage } from './SafeImage'
import { useAuth } from '../hooks/useAuth'
import { bumpListing, deleteListing, promoteListing } from '../lib/queries'
import { fetchPublicSeller, type PublicSeller } from '../lib/phoneVerification'
import { trackEvent } from '../lib/analytics'
import { sendMessage } from '../lib/messages'
import { RatingStars } from './ui/RatingStars'
import { ReviewsSection } from './ReviewsSection'
import { SafetyTips } from './SafetyTips'
import { MasterWorks } from './MasterWorks'
import { isFlyerSource } from './ListingCards'
import { PriceHistoryBlock } from './PriceHistoryBlock'
import { ReportPanel } from './ReportPanel'
import { DetailWide } from './DetailWide'
import type { FeedEntry } from '../lib/types'
import { categoryLabel } from '../lib/constants'
import { useBookmarks } from '../hooks/useBookmarks'
import {
  cn,
  formatDate,
  formatPhone,
  formatPrice,
  safeExternalUrl,
  plural,
  emailHref,
  initials,
  instagramHref,
  maskPhone,
  isPromoted,
  realPhotos,
  telegramHref,
  telHref,
  timeAgo,
  unitLabel,
  viberHref,
  whatsappHref,
} from '../lib/utils'

interface DetailSheetProps {
  entry: FeedEntry | null
  onClose: () => void
  onAuthRequired: () => void
  onDeleted?: () => void
}

export function DetailSheet({ entry, onClose, onAuthRequired }: DetailSheetProps) {
  const open = Boolean(entry)
  const { isSaved, toggle } = useBookmarks()

  return (
    <Sheet open={open} onClose={onClose} full hideHandle>
      {entry && <DetailContent entry={entry} onClose={onClose} onAuthRequired={onAuthRequired} isSaved={isSaved} toggle={toggle} />}
    </Sheet>
  )
}

export interface DetailContentProps {
  entry: FeedEntry
  onClose: () => void
  onAuthRequired: () => void
  onDeleted?: () => void
  isSaved: (type: 'apartment' | 'service' | 'deal', id: string) => boolean
  toggle: (type: 'apartment' | 'service' | 'deal', id: string) => Promise<void>
}

/** В режиме строк объявление открывается в новом широком виде. */
export function DetailContent(props: DetailContentProps) {
  return import.meta.env.VITE_FEED_LAYOUT === 'rows' ? <DetailWide {...props} /> : <DetailClassic {...props} />
}

function DetailClassic({ entry, onClose, onAuthRequired, onDeleted, isSaved, toggle }: DetailContentProps) {
  const item = entry.item
  const type = entry.kind === 'apartment' ? 'apartment' : entry.kind === 'service' ? 'service' : 'deal'
  const vip = isPromoted(item)
  const photos = realPhotos(item.photos)
  const saved = isSaved(type, item.id)
  const { user, isAdmin } = useAuth()
  const [messageOpen, setMessageOpen] = useState(false)
  const [messageText, setMessageText] = useState('')
  const [messageState, setMessageState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [phoneCopied, setPhoneCopied] = useState(false)
  const [canDial, setCanDial] = useState(false)
  const [contactsOpen, setContactsOpen] = useState(false)
  const [seller, setSeller] = useState<PublicSeller | null>(null)
  const canMessage = Boolean(item.owner_id) && !item.source && item.owner_id !== user?.id
  const [promoted, setPromoted] = useState(vip)
  const [promoteBusy, setPromoteBusy] = useState(false)
  const [views, setViews] = useState(Number(item.views) || 0)
  const [bumpedAt, setBumpedAt] = useState<string | null>(item.bumped_at ?? null)
  const [bumpBusy, setBumpBusy] = useState(false)
  const [bumpNote, setBumpNote] = useState<string | null>(null)
  const [deleteStep, setDeleteStep] = useState<'idle' | 'confirm' | 'busy'>('idle')
  const [deleteNote, setDeleteNote] = useState<string | null>(null)
  const navigate = useNavigate()
  const canBump = isAdmin
  const isOwner = Boolean(item.owner_id) && item.owner_id === user?.id
  const canManage = isAdmin || isOwner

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
    trackEvent('listing_view', { kind: type, id: item.id, city: item.city })
    const key = `citypulse_viewed:${type}:${item.id}`
    let last = 0
    try {
      last = Number(window.sessionStorage.getItem(key) ?? 0)
    } catch {
      last = 0
    }
    if (Date.now() - last > 30 * 60 * 1000) {
      try {
        window.sessionStorage.setItem(key, String(Date.now()))
      } catch {
        // приватный режим - просто не запоминаем
      }
      setViews((current) => current + 1)
    }
  }, [type, item.id, item.city])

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
    try {
      await promoteListing(type, item.id, days)
      setPromoted(days > 0)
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
    const result = await sendMessage({
      kind: type,
      id: item.id,
      title: item.title,
      toUser: item.owner_id,
      body: messageText,
    })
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

  useEffect(() => {
    setCanDial(window.matchMedia('(pointer: coarse)').matches)
  }, [])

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

  const phoneTel = telHref(item.contact_phone)
  const telegramLink = telegramHref(item.contact_telegram)
  const viberLink = viberHref(item.contact_viber || item.contact_phone)
  const instagramLink = instagramHref(item.contact_instagram)
  const emailLink = emailHref(item.contact_email)
  const whatsappLink = whatsappHref(item.contact_whatsapp || item.contact_phone)
  const archived = !item.is_active
  const hasContacts =
    !archived && Boolean(phoneTel || telegramLink || viberLink || instagramLink || emailLink || whatsappLink)

  useEffect(() => {
    setContactsOpen(false)
  }, [item.id])

  const tab = entry.kind === 'service' ? (entry.item.section === 'repair' ? 'masters' : 'services') : 'deals'

  return (
    <div className="min-h-full bg-white">
      <div className="relative">
        <Gallery
          photos={photos.filter((url) => !isStockCover(url))}
          title={item.title}
          kind={entry.kind}
          contain={entry.kind === 'deal' && isFlyerSource(item.source)}
        />

        <div className="absolute left-3 top-3 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Назад"
            className="grid h-10 w-10 place-items-center rounded-full bg-slate-900/40 text-white shadow-sm backdrop-blur transition active:scale-95"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <button
          type="button"
          aria-label={saved ? 'Убрать из избранного' : 'В избранное'}
          onClick={() => void toggle(type, item.id)}
          className={cn(
            'absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full shadow-sm backdrop-blur transition active:scale-90',
            saved ? 'bg-white text-rose-500' : 'bg-slate-900/40 text-white',
          )}
        >
          <Heart size={18} fill={saved ? 'currentColor' : 'none'} strokeWidth={2.2} />
        </button>
      </div>

      <div className="relative -mt-5 rounded-t-3xl bg-white px-5 pb-8 pt-5">
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          {vip && (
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
            <span className="chip bg-brand-50 text-brand-700">
              {categoryLabel(tab, entry.item.category)}
            </span>
          )}
          {entry.kind === 'deal' && entry.item.discount && (
            <span className="chip bg-gradient-to-r from-rose-500 to-orange-500 text-white">
              <Tag size={11} />
              {entry.item.discount}
            </span>
          )}
          <span className="chip bg-slate-100 text-slate-500">{item.city}</span>
          {views > 0 && (
            <span className="chip bg-slate-100 text-slate-500">
              <Eye size={11} />
              {views} {plural(views, 'просмотр', 'просмотра', 'просмотров')}
            </span>
          )}
        </div>

        {archived && (
          <div className="mb-2.5 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-snug text-amber-900 ring-1 ring-amber-200/70">
            <Info size={15} className="mt-0.5 shrink-0" />
            <span>
              Объявление снято с публикации{item.archived_at ? ` ${timeAgo(item.archived_at)}` : ''}. Контакты скрыты,
              но страница остаётся доступной по прямой ссылке.
            </span>
          </div>
        )}

        <h1 className="text-[21px] font-extrabold leading-tight tracking-tight text-slate-900">{item.title}</h1>

        <div className="mt-2.5 flex flex-wrap items-end justify-between gap-2">
          <PriceBlock entry={entry} />
          <span className="text-[12px] text-slate-400">{timeAgo(item.created_at)}</span>
        </div>

        <PriceHistoryBlock entry={entry} />

        {entry.kind === 'service' && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
            <RatingStars value={Number(entry.item.rating)} size={15} showValue />
            <span className="text-[12px] text-slate-500">
              {entry.item.reviews_count > 0
                ? `${entry.item.reviews_count} отзывов`
                : 'Ещё нет отзывов'}
            </span>
          </div>
        )}

        {entry.kind === 'deal' && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
            <RatingStars value={Number(entry.item.rating)} size={15} showValue />
            <span className="text-[12px] text-slate-500">
              {entry.item.reviews_count > 0 ? `${entry.item.reviews_count} отзывов` : 'Ещё нет отзывов'}
            </span>
          </div>
        )}

        <MetaGrid entry={entry} />

        {entry.kind === 'deal' && entry.item.website_url && safeExternalUrl(entry.item.website_url) && (
          <a
            href={safeExternalUrl(entry.item.website_url) ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[13px] font-semibold text-brand-700 ring-1 ring-slate-200 transition active:scale-[.98]"
          >
            Сайт заведения
            <ExternalLink size={13} className="text-slate-400" />
          </a>
        )}

        {entry.kind === 'service' && entry.item.section === 'repair' && <MasterWorks serviceId={item.id} />}

        {item.description && (
          <section className="mt-5">
            <h2 className="text-[15px] font-bold text-slate-900">Описание</h2>
            <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-slate-600">{item.description}</p>
          </section>
        )}

        <section className="mt-5 space-y-2.5">
          {item.address && (
            <div className="flex items-start gap-2.5 text-[13.5px] text-slate-600">
              <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
              <span>
                {item.city}
                {item.address ? `, ${item.address}` : ''}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2.5 text-[13.5px] text-slate-600">
            <CalendarDays size={16} className="shrink-0 text-slate-400" />
            <span>Опубликовано {formatDate(item.created_at)}</span>
          </div>
          {entry.kind === 'deal' && entry.item.valid_until && (
            <div className="flex items-center gap-2.5 text-[13.5px] text-emerald-700">
              <Tag size={16} className="shrink-0" />
              <span>Акция действует до {formatDate(entry.item.valid_until)}</span>
            </div>
          )}
        </section>

        {seller && (
          <button
            type="button"
            onClick={() => navigate(`/seller/${seller.id}`)}
            className="mt-5 flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3 text-left ring-1 ring-slate-200/70 transition active:scale-[.995]"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-brand-500 to-indigo-600 text-[13px] font-bold text-white">
              {seller.avatar_url ? (
                <img src={seller.avatar_url} alt={seller.name} className="h-10 w-10 object-cover" />
              ) : (
                initials(seller.name, '')
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[13px] font-semibold text-slate-900">
                {seller.name}
                {seller.phone_verified && <BadgeCheck size={14} className="text-emerald-500" />}
              </span>
              <span className="block truncate text-[11.5px] text-slate-500">
                {seller.phone_verified ? 'Номер подтверждён' : 'Номер не подтверждён'} · {seller.listings}{' '}
                {plural(seller.listings, 'объявление', 'объявления', 'объявлений')}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-slate-400" />
          </button>
        )}

        {entry.kind === 'deal' && isFlyerSource(entry.item.source) ? (
          <section className="mt-6">
            <h2 className="text-[15px] font-bold text-slate-900">Листовка</h2>
            <p className="mt-1 text-[13px] text-slate-500">
              Страницы листовки можно листать выше. Чтобы разглядеть мелкий шрифт, откройте страницу в полном размере.
            </p>
            <a
              href={photos[0]}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
            >
              <Maximize2 size={16} />
              Открыть в полном размере
            </a>
          </section>
        ) : (
        <section className="mt-6">
          <h2 className="text-[15px] font-bold text-slate-900">Связаться</h2>
          {item.contact_name && <p className="mt-1 text-[13px] text-slate-500">{item.contact_name}</p>}

          {archived ? (
            <p className="mt-2 rounded-xl bg-slate-50 px-3.5 py-3 text-[13px] leading-snug text-slate-500">
              Контакты этого объявления больше не показываются: автор снял его с публикации. Посмотрите похожие
              предложения ниже.
            </p>
          ) : hasContacts ? (
            !contactsOpen ? (
              <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
                <span className="text-[15px] font-bold tabular-nums text-slate-900">
                  {phoneTel ? maskPhone(item.contact_phone) : 'Контакты скрыты'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setContactsOpen(true)
                    trackEvent('contact_reveal', { kind: type, id: item.id, city: item.city })
                  }}
                  className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 transition active:scale-[.98]"
                >
                  <Eye size={14} />
                  Показать
                </button>
              </div>
            ) : (
            <>
              {phoneTel && (
                <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5">
                  {canDial ? (
                    <a
                      href={phoneTel}
                      onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                      className="text-[15px] font-bold tabular-nums text-slate-900"
                    >
                      {formatPhone(item.contact_phone)}
                    </a>
                  ) : (
                    <span className="text-[15px] font-bold tabular-nums text-slate-900">
                      {formatPhone(item.contact_phone)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void copyPhone()}
                    className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 transition active:scale-[.98]"
                  >
                    {phoneCopied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    {phoneCopied ? 'Скопирован' : 'Копировать'}
                  </button>
                </div>
              )}

              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {phoneTel && canDial && (
                  <a
                    href={phoneTel}
                    onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                    className="flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <Phone size={16} />
                    Позвонить
                  </a>
                )}
                {telegramLink && (
                  <a
                    href={telegramLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                    className="flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <Send size={16} />
                    Написать в Telegram
                  </a>
                )}
                {viberLink && canDial && (
                  <a
                    href={viberLink}
                    onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                    className="flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <MessageCircle size={16} />
                    Viber
                  </a>
                )}
                {instagramLink && (
                  <a
                    href={instagramLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                    className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-fuchsia-500 to-rose-500 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <Instagram size={16} />
                    Instagram
                  </a>
                )}
                {item.contact_whatsapp && whatsappLink && (
                  <a
                    href={whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <MessageCircle size={16} />
                    WhatsApp
                  </a>
                )}
                {emailLink && (
                  <a
                    href={emailLink}
                    onClick={() => trackEvent('contact_click', { kind: type, id: item.id, city: item.city })}
                    className="flex items-center justify-center gap-2 rounded-xl bg-slate-700 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <Mail size={16} />
                    Email
                  </a>
                )}
              </div>

            </>
            )
          ) : (
            <p className="mt-2 rounded-xl bg-slate-50 px-3.5 py-3 text-[13px] text-slate-500">
              Автор не указал контакты. Попробуйте написать позже.
            </p>
          )}
        </section>
        )}

        {canManage && (
          <section className="mt-5 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-slate-700">
              <BadgeCheck size={13} className="text-slate-400" />
              {isAdmin ? 'Админ: управление объявлением' : 'Это ваше объявление'}
            </p>

            {deleteStep === 'confirm' ? (
              <div className="mt-2 rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200">
                <p className="text-[12.5px] font-semibold text-rose-800">
                  Снять «{item.title}» с публикации?
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void removeListing()}
                    className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-[12.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
                  >
                    <Trash2 size={13} />
                    Да, снять
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteStep('idle')}
                    className="rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold text-slate-600 ring-1 ring-slate-200"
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
                  className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition active:scale-[.98]"
                >
                  <Pencil size={13} />
                  Изменить
                </button>
                <button
                  type="button"
                  disabled={deleteStep === 'busy'}
                  onClick={() => setDeleteStep('confirm')}
                  className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold text-rose-600 shadow-sm ring-1 ring-rose-200 transition active:scale-[.98] disabled:opacity-60"
                >
                  <Trash2 size={13} />
                  {deleteStep === 'busy' ? 'Снимаем…' : 'Снять с публикации'}
                </button>
              </div>
            )}

            {deleteNote && <p className="mt-1.5 text-[11.5px] text-rose-700">{deleteNote}</p>}
          </section>
        )}

        {canBump && (
          <section className="mt-5 rounded-2xl bg-amber-50/70 p-3 ring-1 ring-amber-200">
            <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-amber-800">
              <Sparkles size={13} />
              Админ: закрепление и поднятие
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bumpBusy}
                onClick={() => void applyBump()}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-[12.5px] font-semibold text-white shadow-sm transition active:scale-[.98] disabled:opacity-60"
              >
                <ArrowUp size={13} />
                {bumpBusy ? 'Поднимаем…' : 'Поднять в топ ленты'}
              </button>
              {bumpedAt && <span className="text-[11.5px] text-amber-700">поднято {timeAgo(bumpedAt)}</span>}
            </div>
            {bumpNote && <p className="mt-1.5 text-[11.5px] text-amber-800">{bumpNote}</p>}
            {isAdmin && (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-amber-200/70 pt-2">
                <select
                disabled={promoteBusy}
                defaultValue=""
                onChange={(event) => {
                  const days = Number(event.target.value)
                  event.target.value = ''
                  if (days) void applyPromotion(days)
                }}
                className="rounded-lg bg-white px-2.5 py-2 text-[12.5px] font-semibold text-slate-700 ring-1 ring-amber-200"
              >
                <option value="">Закрепить на…</option>
                {[7, 14, 30, 60, 90, 180, 365].map((days) => (
                  <option key={days} value={days}>
                    {days === 365 ? '1 год' : `${days} дней`}
                  </option>
                ))}
              </select>
              {promoted && (
                <button
                  type="button"
                  disabled={promoteBusy}
                  onClick={() => void applyPromotion(0)}
                  className="rounded-lg bg-white px-2.5 py-2 text-[12.5px] font-semibold text-slate-600 ring-1 ring-slate-200"
                >
                  Снять закреп
                </button>
              )}
              {promoted && <span className="text-[11.5px] text-amber-700">сейчас в топе</span>}
              </div>
            )}
          </section>
        )}

        {canMessage && (
          <div className="mt-2.5">
            {messageOpen ? (
              <div className="rounded-xl bg-slate-50 p-3">
                <textarea
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="Здравствуйте! Объявление ещё актуально?"
                  className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13.5px] text-slate-700 outline-none focus:border-brand-400"
                />
                {messageState === 'error' && (
                  <p className="mt-1.5 text-[12px] text-rose-600">Не удалось отправить. Попробуйте ещё раз.</p>
                )}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void submitMessage()}
                    disabled={messageState === 'sending' || !messageText.trim()}
                    className="btn-primary flex-1 py-2.5 text-[13.5px] disabled:opacity-60"
                  >
                    {messageState === 'sending' ? 'Отправляем…' : 'Отправить'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMessageOpen(false)}
                    className="rounded-xl bg-white px-4 py-2.5 text-[13.5px] font-semibold text-slate-500 ring-1 ring-slate-200"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMessageState('idle')
                  setMessageOpen(true)
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-3 text-[13.5px] font-semibold text-white shadow-sm transition active:scale-[.98]"
              >
                <Send size={16} />
                Написать сообщение
              </button>
            )}
            {messageState === 'sent' && (
              <p className="mt-1.5 text-[12.5px] text-emerald-600">
                Сообщение отправлено. Автор увидит его в разделе «Сообщения».
              </p>
            )}
          </div>
        )}

        {(entry.kind === 'service' || entry.kind === 'deal') && (
          <ReviewsSection
            itemType={entry.kind === 'service' ? 'service' : 'deal'}
            itemId={item.id}
            ownerId={item.owner_id}
            onAuthRequired={onAuthRequired}
          />
        )}

        <section className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-400">
            <Info size={13} />
            Важно знать
          </p>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-500">
            Avizo BY - доска объявлений. Администрация не участвует в сделках и не несёт ответственности за качество
            товаров и услуг, достоверность описаний, оплату и другие последствия покупок. Проверяйте продавца,
            документы и товар, договаривайтесь напрямую.
          </p>
        </section>

        <SafetyTips />

        <ReportPanel
          itemType={entry.kind === 'service' ? 'service' : entry.kind === 'deal' ? 'deal' : 'apartment'}
          itemId={item.id}
          onAuthRequired={onAuthRequired}
        />
      </div>
    </div>
  )
}

function PriceBlock({ entry }: { entry: FeedEntry }) {
  if (entry.kind === 'apartment') {
    return (
      <div>
        <span className="text-[26px] font-extrabold leading-none tracking-tight text-slate-900">
          {formatPrice(entry.item.price, unitLabel(entry.item.price_unit))}
        </span>
        {entry.item.price_unit === 'month' && <p className="mt-1 text-[12px] text-slate-400">без коммунальных</p>}
      </div>
    )
  }
  if (entry.kind === 'service') {
    return (
      <div>
        <span className="text-[22px] font-extrabold leading-none tracking-tight text-slate-900">
          {entry.item.price_from !== null ? `от ${formatPrice(entry.item.price_from, unitLabel(entry.item.price_unit))}` : 'Цена по договорённости'}
        </span>
        {entry.item.experience_years ? (
          <p className="mt-1 text-[12px] text-slate-400">Опыт работы {entry.item.experience_years} лет</p>
        ) : null}
      </div>
    )
  }
  return (
    <div>
      <span className="text-[20px] font-extrabold leading-none tracking-tight text-slate-900">
        {entry.item.place_name || 'Локальная акция'}
      </span>
      {entry.item.discount && !isFlyerSource(entry.item.source) && (
        <p className="mt-1 text-[12px] font-semibold text-rose-500">{entry.item.discount}</p>
      )}
    </div>
  )
}

function MetaGrid({ entry }: { entry: FeedEntry }) {
  const rows: Array<{ label: string; value: string }> = []

  if (entry.kind === 'apartment') {
    if (entry.item.rooms !== null) {
      rows.push({
        label: 'Комнат',
        value: entry.item.rooms === 0 ? 'Студия' : String(entry.item.rooms),
      })
    }
    if (entry.item.area) rows.push({ label: 'Площадь', value: `${entry.item.area} м²` })
    if (entry.item.floor) {
      rows.push({
        label: 'Этаж',
        value: `${entry.item.floor}${entry.item.total_floors ? ` / ${entry.item.total_floors}` : ''}`,
      })
    }
    if (entry.item.district) rows.push({ label: 'Район', value: entry.item.district })
    rows.push({
      label: entry.item.price_unit === 'total' ? 'Продажа' : 'Аренда',
      value:
        entry.item.price_unit === 'total'
          ? 'Квартира'
          : entry.item.price_unit === 'day'
            ? 'Посуточно'
            : 'Долгосрочно',
    })
  }

  if (entry.kind === 'service') {
    rows.push({ label: 'Город', value: entry.item.city })
    if (entry.item.experience_years) rows.push({ label: 'Опыт', value: `${entry.item.experience_years} лет` })
  }

  if (entry.kind === 'deal') {
    rows.push({ label: 'Город', value: entry.item.city })
    if (entry.item.place_name) rows.push({ label: 'Заведение', value: entry.item.place_name })
  }

  if (!rows.length) return null

  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      {rows.map((row) => (
        <div key={row.label} className="rounded-xl bg-slate-50 px-3 py-2.5">
          <p className="text-[10.5px] uppercase tracking-wide text-slate-400">{row.label}</p>
          <p className="mt-0.5 truncate text-[13.5px] font-semibold text-slate-800">{row.value}</p>
        </div>
      ))}
    </div>
  )
}

function Gallery({
  photos,
  title,
  kind,
  contain = false,
}: {
  photos: string[]
  title: string
  kind: FeedEntry['kind']
  contain?: boolean
}) {
  const [index, setIndex] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const Icon = kind === 'apartment' ? Building2 : kind === 'service' ? Wrench : Tag

  useEffect(() => {
    setIndex(0)
    if (ref.current) ref.current.scrollLeft = 0
  }, [title])

  const go = useCallback(
    (delta: number) => {
      const element = ref.current
      if (!element) return
      element.scrollBy({ left: delta * element.clientWidth, behavior: 'smooth' })
    },
    [],
  )

  useEffect(() => {
    if (photos.length < 2) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') go(-1)
      if (event.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, photos.length])

  const onScroll = useMemo(
    () => () => {
      const element = ref.current
      if (!element) return
      const width = element.clientWidth || 1
      setIndex(Math.round(element.scrollLeft / width))
    },
    [],
  )

  if (!photos.length) {
    return (
      <div className="relative h-[240px] w-full overflow-hidden bg-gradient-to-br from-brand-500 via-brand-600 to-slate-900">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,.35),transparent_55%)]" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/90">
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white/15 backdrop-blur">
            <Icon size={28} />
          </div>
          <p className="max-w-[260px] text-center text-[13px] font-medium text-white/80">{title}</p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn('relative w-full', contain ? 'bg-white' : 'bg-slate-100')}>
      <div
        ref={ref}
        onScroll={onScroll}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
      >
        {photos.map((photo, photoIndex) => (
          <div
            key={photo + photoIndex}
            className={cn('w-full shrink-0 snap-center', contain ? 'h-[460px]' : 'aspect-[4/3] max-h-[70vh]')}
          >
            <SafeImage
              src={photo}
              alt={`${title} - фото ${photoIndex + 1}`}
              variant="detail"
              className="h-full w-full object-contain"
              fallbackLabel="Фото недоступно"
            />
          </div>
        ))}
      </div>

      {photos.length > 1 && (
        <>
          {index > 0 && (
            <button
              type="button"
              aria-label="Предыдущее фото"
              onClick={() => go(-1)}
              className="absolute left-2.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-slate-900/45 text-white backdrop-blur transition hover:bg-slate-900/70"
            >
              <ChevronLeft size={20} />
            </button>
          )}
          {index < photos.length - 1 && (
            <button
              type="button"
              aria-label="Следующее фото"
              onClick={() => go(1)}
              className="absolute right-2.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-slate-900/45 text-white backdrop-blur transition hover:bg-slate-900/70"
            >
              <ChevronRight size={20} />
            </button>
          )}
          <div className="absolute inset-x-0 bottom-7 flex justify-center gap-1.5">
            {photos.map((photo, photoIndex) => (
              <button
                key={photo + photoIndex}
                type="button"
                aria-label={`Фото ${photoIndex + 1}`}
                onClick={() => {
                  const element = ref.current
                  if (!element) return
                  element.scrollTo({ left: photoIndex * element.clientWidth, behavior: 'smooth' })
                }}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  photoIndex === index ? 'w-5 bg-white' : 'w-1.5 bg-white/60',
                )}
              />
            ))}
          </div>
          <span className="absolute right-3 top-3 rounded-full bg-slate-900/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            {index + 1} / {photos.length}
          </span>
        </>
      )}
    </div>
  )
}
