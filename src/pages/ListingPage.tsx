import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DetailWide } from '../components/DetailWide'
import { AuthSheet } from '../components/AuthSheet'
import { useBookmarks } from '../hooks/useBookmarks'
import { fetchListing, type ListingKind } from '../lib/queries'
import type { FeedEntry } from '../lib/types'
import { SITE_URL, useSeo, useSiteMeta } from '../lib/seo'
import { socialImageUrl } from '../lib/imageProxy'
import { listingPath } from '../lib/slug'

// Сколько дней снятое объявление остаётся в поиске. Дальше страница живёт, но с noindex.
const ARCHIVED_INDEX_DAYS = 90

const KIND_MAP: Record<string, FeedEntry['kind']> = {
  apartment: 'apartment',
  service: 'service',
  deal: 'deal',
}

/** Разметка товара: та же, что в готовой странице, чтобы после загрузки приложения не было двух разных версий. */
function listingJsonLd(entry: FeedEntry, brand: string) {
  const url = `${SITE_URL}${listingPath(entry.kind, entry.item.id, entry.item.title)}`
  const price = entry.kind === 'apartment' ? entry.item.price : entry.kind === 'service' ? entry.item.price_from : null
  const today = new Date().toISOString().slice(0, 10)
  const validUntil = entry.kind === 'deal' ? (entry.item.valid_until ?? null) : null
  const available = entry.item.is_active !== false && !(validUntil && validUntil.slice(0, 10) < today)
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: entry.item.title,
    description: entry.item.description?.slice(0, 300) || entry.item.title,
    image: entry.item.photos?.length ? entry.item.photos.map((photo) => socialImageUrl(photo)) : undefined,
    url,
    brand: { '@type': 'Brand', name: brand },
    ...(price
      ? {
          offers: {
            '@type': 'Offer',
            price: Math.round(Number(price)),
            priceCurrency: 'BYN',
            availability: available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url,
          },
        }
      : {}),
  }
}

export function ListingPage() {
  const { kind: rawKind = '', id = '' } = useParams()
  const navigate = useNavigate()
  const { isSaved, toggle } = useBookmarks()
  const [entry, setEntry] = useState<FeedEntry | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [authOpen, setAuthOpen] = useState(false)
  const site = useSiteMeta()

  const kind = KIND_MAP[rawKind]

  useEffect(() => {
    if (!kind || !id) {
      setState('missing')
      return
    }
    let active = true
    setState('loading')
    fetchListing(kind as ListingKind, id)
      .then((item) => {
        if (!active) return
        if (!item) {
          setState('missing')
          return
        }
        setEntry({ kind, item } as FeedEntry)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('missing')
      })
    return () => {
      active = false
    }
  }, [kind, id])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [id])

  // Ссылка без слов из заголовка тоже работает: адресная строка добирает красивый вариант.
  useEffect(() => {
    if (!entry || !kind) return
    const target = listingPath(kind, entry.item.id, entry.item.title)
    const trim = (value: string) => value.replace(/\/+$/, '')
    if (trim(window.location.pathname) !== trim(target)) navigate(target, { replace: true })
  }, [entry, kind, navigate])

  const back = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/apartments')
  }

  const archived = Boolean(entry && !entry.item.is_active)
  // Снятые объявления остаются в поиске 90 дней после архивации: страница с пометкой
  // приносит переходы, а потом уходит в noindex и выпадает из выдачи.
  const archivedDays = entry?.item.archived_at
    ? (Date.now() - new Date(entry.item.archived_at).getTime()) / 86400000
    : null
  const archivedIndexable =
    archived && archivedDays !== null && Number.isFinite(archivedDays) && archivedDays <= ARCHIVED_INDEX_DAYS
  const seo = entry
    ? {
        title: `${archived ? 'Снято с публикации: ' : ''}${entry.item.title} - ${entry.item.city} | ${site.name}`,
        noindex: archived && !archivedIndexable,
        description: (entry.item.description || `${entry.item.city}: ${entry.item.title}. Фото, цена и контакты на ${site.name}.`)
          .replace(/\s+/g, ' ')
          .slice(0, 300),
        path: `${listingPath(kind as string, id, entry.item.title)}/`,
        image: entry.item.photos?.[0] ? socialImageUrl(entry.item.photos[0]) : null,
        jsonLd: listingJsonLd(entry, site.name),
      }
    : null

  useSeo(
    seo ?? {
      title: `Объявление не найдено | ${site.name}`,
      description: 'Объявление снято с публикации или ссылка устарела.',
      noindex: true,
    },
  )

  if (state === 'loading') {
    return (
      <div className="mx-auto w-full max-w-[880px] px-4 py-5">
        <div className="skeleton h-[280px] rounded-2xl" />
        <div className="skeleton mt-4 h-8 w-2/3 rounded-xl" />
        <div className="skeleton mt-3 h-24 rounded-xl" />
      </div>
    )
  }

  if (state === 'missing' || !entry) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[19px] font-extrabold text-slate-900">Объявление не найдено</p>
        <p className="mt-1.5 text-[15px] text-slate-500">
          Возможно, его сняли с публикации или ссылка устарела.
        </p>
        <Link to="/apartments/" className="btn-primary mx-auto mt-5 inline-flex px-5">
          Смотреть квартиры
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1170px] pb-6 lg:px-4 lg:pt-4">
      <div className="bg-white lg:rounded-3xl lg:shadow-card lg:ring-1 lg:ring-slate-900/5">
        <DetailWide
          entry={entry}
          onClose={back}
          onAuthRequired={() => setAuthOpen(true)}
          onDeleted={() => {
            if (entry.kind === 'apartment') navigate('/apartments')
            else if (entry.kind === 'service')
              navigate((entry.item as { section?: string }).section === 'repair' ? '/masters' : '/services')
            else navigate('/deals')
          }}
          isSaved={isSaved}
          toggle={toggle}
        />
      </div>

      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}
