import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BadgeCheck, ChevronLeft, MapPin, MessageSquare, Send, ShieldCheck, Star } from 'lucide-react'
import { fetchPublicSeller, type PublicSeller } from '../lib/phoneVerification'
import { fetchReviewsFor, fetchSellerEntries } from '../lib/queries'
import { resolveSeller } from '../lib/sellers'
import type { FeedEntry, Review } from '../lib/types'
import { CompactEntryCard } from '../components/CompactEntryCard'
import { RatingStars } from '../components/ui/RatingStars'
import { VerifiedBadge } from '../components/VerifiedBadge'
import { useSeo } from '../lib/seo'
import { cn, initials, plural } from '../lib/utils'

const TABS = ['Объявления', 'Отзывы', 'Проверки'] as const

function monthYear(value: string): string {
  const date = new Date(value)
  return date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
}

function reviewDate(value: string): string {
  return new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
}

export function SellerPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [seller, setSeller] = useState<PublicSeller | null>(null)
  const [sellerId, setSellerId] = useState('')
  const [canonical, setCanonical] = useState('')
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [tab, setTab] = useState<(typeof TABS)[number]>('Объявления')

  useSeo({
    title: seller ? `${seller.name} - продавец на Avizo BY` : 'Профиль продавца - Avizo BY',
    description: seller
      ? `${seller.name}: ${seller.listings} ${plural(seller.listings, 'объявление', 'объявления', 'объявлений')} на Avizo BY.`
      : 'Публичный профиль продавца на Avizo BY.',
    path: `/seller/${canonical || id}/`,
    noindex: !seller,
  })

  useEffect(() => {
    if (!id) {
      setState('missing')
      return
    }
    let active = true
    setState('loading')
    resolveSeller(id)
      .then((resolved) => {
        if (!active) return
        if (!resolved) {
          setState('missing')
          return
        }
        setSellerId(resolved.id)
        if (resolved.slug) setCanonical(resolved.slug)
        if (resolved.slug && resolved.slug !== id) {
          navigate(`/seller/${resolved.slug}/`, { replace: true })
        }
      })
      .catch(() => {
        if (active) setState('missing')
      })
    return () => {
      active = false
    }
  }, [id, navigate])

  useEffect(() => {
    if (!sellerId) return
    let active = true
    setState('loading')
    Promise.all([fetchPublicSeller(sellerId), fetchSellerEntries(sellerId)])
      .then(async ([profile, listings]) => {
        if (!active) return
        if (!profile) {
          setState('missing')
          return
        }
        setSeller(profile)
        setEntries(listings)
        setState('ready')
        const ids = listings.map((entry) => entry.item.id)
        if (ids.length) {
          const rows = await fetchReviewsFor(ids).catch(() => [] as Review[])
          if (active) setReviews(rows)
        }
      })
      .catch(() => {
        if (active) setState('missing')
      })
    return () => {
      active = false
    }
  }, [sellerId])

  const rating = useMemo(() => {
    if (!reviews.length) return seller?.rating ?? null
    const sum = reviews.reduce((total, row) => total + row.rating, 0)
    return Math.round((sum / reviews.length) * 10) / 10
  }, [reviews, seller])

  if (state === 'loading') {
    return (
      <div className="mx-auto max-w-[760px] px-4 pt-4 lg:px-6">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="skeleton h-16 w-16 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-40" />
              <div className="skeleton h-3 w-28" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (state === 'missing' || !seller) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[19px] font-extrabold text-slate-900">Профиль не найден</p>
        <p className="mt-1.5 text-[15px] text-slate-500">Возможно, продавец удалил аккаунт или ссылка устарела.</p>
        <Link to="/" className="btn-primary mx-auto mt-5 inline-flex px-5">
          На главную
        </Link>
      </div>
    )
  }

  const firstEntry = entries[0]
  const reviewsCount = reviews.length || seller.reviews_count

  return (
    <div className="px-4 pb-10 pt-4 lg:px-6">
      <div className="mx-auto max-w-[760px]">
        <button
          type="button"
          onClick={() => {
            if (window.history.state && window.history.state.idx > 0) navigate(-1)
            else navigate('/')
          }}
          className="mb-3 inline-flex items-center gap-1 text-[14.5px] font-medium text-slate-500"
        >
          <ChevronLeft size={15} />
          Назад
        </button>

        <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5">
          <div className="flex items-start gap-3">
            <div className="relative shrink-0">
              {seller.avatar_url ? (
                <img src={seller.avatar_url} alt={seller.name} className="h-16 w-16 rounded-2xl object-cover" />
              ) : (
                <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-indigo-600 text-[22px] font-bold text-white">
                  {initials(seller.name, '')}
                </div>
              )}
              {seller.phone_verified && (
                <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-[21px] font-bold text-slate-900">{seller.name}</h1>
                {seller.phone_verified && <VerifiedBadge size="md" />}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[14px] text-slate-500">
                {seller.cities?.[0] && (
                  <>
                    <MapPin size={12} />
                    {seller.cities[0]}
                    <span className="text-slate-300">·</span>
                  </>
                )}
                на Avizo с {monthYear(seller.member_since)}
              </div>
              {rating !== null && (
                <div className="mt-1.5 flex items-center gap-1.5">
                  <RatingStars value={rating} showValue size={13} />
                  <span className="text-[13.5px] text-slate-400">
                    {reviewsCount} {plural(reviewsCount, 'отзыв', 'отзыва', 'отзывов')}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {seller.phone_verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[13px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
                <BadgeCheck size={12} />
                Номер подтверждён
              </span>
            ) : (
              <span className="rounded-full bg-slate-50 px-2 py-1 text-[13px] font-medium text-slate-500 ring-1 ring-slate-200">
                Номер не подтверждён
              </span>
            )}
            {seller.telegram && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[13px] font-semibold text-brand-700 ring-1 ring-brand-100">
                <Send size={12} />
                @{seller.telegram}
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50 py-2.5 text-center">
            <div>
              <div className="text-[18px] font-bold text-slate-900">{seller.listings}</div>
              <div className="text-[12.5px] text-slate-500">объявлений</div>
            </div>
            <div>
              <div className="text-[18px] font-bold text-slate-900">{reviewsCount}</div>
              <div className="text-[12.5px] text-slate-500">отзывов</div>
            </div>
            <div>
              <div className="text-[18px] font-bold text-slate-900">{rating ?? '-'}</div>
              <div className="text-[12.5px] text-slate-500">рейтинг</div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (firstEntry) {
                  navigate(`/profile/messages/${firstEntry.kind}/${firstEntry.item.id}/${id}`, {
                    state: { listingTitle: firstEntry.item.title },
                  })
                } else {
                  setTab('Объявления')
                }
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2.5 text-[15px] font-semibold text-white"
            >
              <MessageSquare size={15} />
              Написать
            </button>
            <button
              type="button"
              onClick={() => setTab('Объявления')}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-[15px] font-semibold text-slate-700"
            >
              <Star size={15} />
              Все объявления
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
                'flex-1 rounded-lg px-2 py-2 text-[14.5px] font-semibold transition',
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
              <div className="rounded-2xl bg-white p-6 text-center text-[14.5px] text-slate-400 ring-1 ring-slate-900/5">
                Активных объявлений нет
              </div>
            ) : (
              entries.map((entry) => <CompactEntryCard key={entry.item.id} entry={entry} />)
            )}
          </div>
        )}

        {tab === 'Отзывы' && (
          <div className="mt-3 space-y-2.5">
            {reviews.length === 0 ? (
              <div className="rounded-2xl bg-white p-6 text-center text-[14.5px] text-slate-400 ring-1 ring-slate-900/5">
                Отзывов пока нет
              </div>
            ) : (
              reviews.map((review) => (
                <article key={review.id} className="rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-[13.5px] font-bold text-slate-600">
                      {initials(review.author_name ?? '', '')}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-semibold text-slate-900">{review.author_name || 'Покупатель'}</div>
                      <div className="text-[13px] text-slate-400">{reviewDate(review.created_at)}</div>
                    </div>
                    <RatingStars value={review.rating} size={12} />
                  </div>
                  {review.comment && (
                    <p className="mt-2 text-[14.5px] leading-relaxed text-slate-700">{review.comment}</p>
                  )}
                  {review.reply && (
                    <div className="mt-2.5 rounded-lg bg-slate-50 px-3 py-2 text-[13.5px] leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-700">Ответ продавца: </span>
                      {review.reply}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        )}

        {tab === 'Проверки' && (
          <div className="mt-3 space-y-2">
            <div className="flex items-start gap-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5">
              <span
                className={cn(
                  'grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1',
                  seller.phone_verified
                    ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
                    : 'bg-slate-50 text-slate-500 ring-slate-200',
                )}
              >
                <ShieldCheck size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-slate-900">
                  {seller.phone_verified ? 'Телефон подтверждён через Telegram' : 'Телефон не подтверждён'}
                </div>
                <div className="mt-0.5 text-[13.5px] text-slate-500">
                  {seller.phone_verified
                    ? 'Номер привязан к аккаунту и не менялся после проверки'
                    : 'Продавец пока не прошёл проверку номера'}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                <BadgeCheck size={17} />
              </span>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-slate-900">Аккаунт на Avizo с {monthYear(seller.member_since)}</div>
                <div className="mt-0.5 text-[13.5px] text-slate-500">
                  {seller.listings} {plural(seller.listings, 'активное объявление', 'активных объявления', 'активных объявлений')}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
