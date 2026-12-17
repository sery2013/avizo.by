import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DetailContent } from '../components/DetailSheet'
import { AuthSheet } from '../components/AuthSheet'
import { useBookmarks } from '../hooks/useBookmarks'
import { fetchListing, fetchSimilarListings, type ListingKind } from '../lib/queries'
import { CompactEntryCard } from '../components/CompactEntryCard'
import { ShareRow } from '../components/ShareRow'
import type { FeedEntry } from '../lib/types'
import { SITE_URL, useSeo, useSiteMeta } from '../lib/seo'
import { cityIn } from '../lib/constants'
import { socialImageUrl } from '../lib/imageProxy'
import { listingPath } from '../lib/slug'

const KIND_MAP: Record<string, FeedEntry['kind']> = {
  apartment: 'apartment',
  service: 'service',
  deal: 'deal',
}

/** Разметка товара: та же, что в готовой странице, чтобы после загрузки приложения не было двух разных версий. */
function listingJsonLd(entry: FeedEntry, brand: string) {
  const url = `${SITE_URL}${listingPath(entry.kind, entry.item.id, entry.item.title)}`
  const price = entry.kind === 'apartment' ? entry.item.price : entry.kind === 'service' ? entry.item.price_from : null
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
            availability: 'https://schema.org/InStock',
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
  const [similar, setSimilar] = useState<FeedEntry[]>([])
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

  useEffect(() => {
    if (!entry) {
      setSimilar([])
      return
    }
    let active = true
    fetchSimilarListings(entry.kind, entry.item.city, entry.item.id, 6)
      .then((items) => {
        if (active) setSimilar(items)
      })
      .catch(() => {
        if (active) setSimilar([])
      })
    return () => {
      active = false
    }
  }, [entry])

  const back = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/apartments')
  }

  const archived = Boolean(entry && !entry.item.is_active)
  const seo = entry
    ? {
        title: `${archived ? 'Снято с публикации: ' : ''}${entry.item.title} - ${entry.item.city} | ${site.name}`,
        noindex: archived,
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
        <p className="text-[17px] font-extrabold text-slate-900">Объявление не найдено</p>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Возможно, его сняли с публикации или ссылка устарела.
        </p>
        <Link to="/apartments" className="btn-primary mx-auto mt-5 inline-flex px-5">
          Смотреть квартиры
        </Link>
      </div>
    )
  }

  const similarItems = similar.length > 2 && similar.length % 2 === 1 ? similar.slice(0, -1) : similar

  const wide = import.meta.env.VITE_FEED_LAYOUT === 'rows'

  return (
    <div className={wide ? 'mx-auto w-full max-w-[1120px] pb-6 lg:px-4 lg:pt-4' : 'mx-auto w-full max-w-[880px] pb-6 lg:px-4 lg:pt-4'}>
      <div
        className={
          wide
            ? 'bg-white lg:rounded-3xl lg:shadow-card lg:ring-1 lg:ring-slate-900/5'
            : 'overflow-hidden bg-white lg:rounded-3xl lg:shadow-card lg:ring-1 lg:ring-slate-900/5'
        }
      >
        <DetailContent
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
      {!wide && (
        <div className="px-4 lg:px-0">
          <ShareRow title={entry.item.title} />
        </div>
      )}

      {!wide && similarItems.length > 0 && (
        <section className="mt-7 px-4 lg:px-0">
          <h2 className="text-[15px] font-bold text-slate-900">Похожие объявления в {cityIn(entry.item.city)}</h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {similarItems.map((item) => (
              <CompactEntryCard key={`${item.kind}-${item.item.id}`} entry={item} />
            ))}
          </div>
        </section>
      )}

      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}
