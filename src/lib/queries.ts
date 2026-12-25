import { AVATARS_BUCKET, getSupabase, STORAGE_BUCKET } from './supabase'
import { ALL_CITIES } from './constants'
import { distanceKm, hasCoords, type LatLng } from './geo'
import type {
  Ad,
  Apartment,
  BannerSlot,
  Bookmark,
  ContactSet,
  FeedEntry,
  FeedFilters,
  IntegrationSettings,
  ItemType,
  LocalDeal,
  Profile,
  MasterWork,
  PriceRow,
  Report,
  ReportReason,
  ReportStatus,
  AiSettings,
  Review,
  SiteSettings,
  Service,
  TabKey,
} from './types'
import { compressImage, isAdActive, isPromoted, ratingOf, sortPriceOf } from './utils'

export const FEED_PAGE_SIZE = 12

export interface FeedPage<T> {
  items: T[]
  total: number
}
const ADMIN_LIMIT = 300

export function errorMessage(error: unknown): string {
  if (!error) return 'Неизвестная ошибка'
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  const maybe = error as { message?: string; details?: string; hint?: string }
  return maybe.message || maybe.details || maybe.hint || 'Не удалось выполнить запрос'
}

function sanitizeSearch(value: string): string {
  return value.replace(/[,()%]/g, ' ').trim()
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

function cityFilter(query: any, city: string) {
  return city && city !== ALL_CITIES ? query.eq('city', city) : query
}

function priceBounds(filters: FeedFilters) {
  const min = filters.priceMin ? Number(filters.priceMin) : null
  const max = filters.priceMax ? Number(filters.priceMax) : null
  return {
    min: min !== null && Number.isFinite(min) ? min : null,
    max: max !== null && Number.isFinite(max) ? max : null,
  }
}

// ---------------------------------------------------------------------------
// Feeds
// ---------------------------------------------------------------------------

/** Начало окна «за сутки» для быстрого фильтра. */
function freshSince(): string {
  return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
}

/** Объявления без единого контакта не публикуем в ленте. */
const HAS_CONTACT = [
  'contact_phone.not.is.null',
  'contact_telegram.not.is.null',
  'contact_viber.not.is.null',
  'contact_instagram.not.is.null',
  'contact_email.not.is.null',
  'contact_whatsapp.not.is.null',
].join(',')

export async function fetchApartments(
  city: string,
  filters: FeedFilters,
  page = 1,
  pageSize = FEED_PAGE_SIZE,
): Promise<FeedPage<Apartment>> {
  const sb = getSupabase()
  let query = sb.from('apartments').select('*', { count: 'exact' }).eq('is_active', true).or(HAS_CONTACT)
  query =
    filters.sort === 'price_asc' || filters.sort === 'price_desc'
      ? query
          .order('price', { ascending: filters.sort === 'price_asc', nullsFirst: false })
          .order('id', { ascending: false })
      : query
          .order('is_promoted', { ascending: false })
          .order('sort_at', { ascending: false })
          .order('id', { ascending: false })

  query = cityFilter(query, city)

  const q = sanitizeSearch(filters.q)
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,address.ilike.%${q}%`)
  if (filters.district) query = query.eq('district', filters.district)
  if (filters.rent) query = query.eq('price_unit', filters.rent)
  if (filters.deal) query = query.eq('deal_type', filters.deal)
  if (filters.property) query = query.eq('property_type', filters.property)
  if (filters.rooms.length) query = query.in('rooms', filters.rooms)
  if (filters.roomsMin) query = query.gte('rooms', filters.roomsMin)
  if (filters.metro) query = query.eq('metro_station', filters.metro)
  if (filters.metroWalk > 0) query = query.lte('metro_minutes', filters.metroWalk)
  if (filters.nearMetro) query = query.not('metro_station', 'is', null)
  if (filters.ownerOnly) query = query.eq('is_owner', true)
  if (filters.freshOnly) query = query.gte('created_at', freshSince())

  const { min, max } = priceBounds(filters)
  if (min !== null) query = query.gte('price', min)
  if (max !== null) query = query.lte('price', max)

  const from = (Math.max(1, page) - 1) * pageSize
  const { data, error, count } = await query.range(from, from + pageSize - 1)
  if (error) throw error
  return { items: (data ?? []) as Apartment[], total: count ?? 0 }
}

export async function fetchServices(
  section: 'repair' | 'other',
  city: string,
  filters: FeedFilters,
  page = 1,
  pageSize = FEED_PAGE_SIZE,
  jobsOnly = false,
): Promise<FeedPage<Service>> {
  const sb = getSupabase()
  let query = sb
    .from('services')
    .select('*', { count: 'exact' })
    .eq('is_active', true)
    .eq('section', section)
    .eq('is_job', jobsOnly)
    .or(HAS_CONTACT)
  query =
    filters.sort === 'price_asc' || filters.sort === 'price_desc'
      ? query
          .order('price_from', { ascending: filters.sort === 'price_asc', nullsFirst: false })
          .order('id', { ascending: false })
      : query
          .order('is_promoted', { ascending: false })
          .order('sort_at', { ascending: false })
          .order('id', { ascending: false })

  query = cityFilter(query, city)

  const q = sanitizeSearch(filters.q)
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,category.ilike.%${q}%`)
  if (filters.category) query = query.eq('category', filters.category)
  if (filters.freshOnly) query = query.gte('created_at', freshSince())

  const { min, max } = priceBounds(filters)
  if (min !== null) query = query.gte('price_from', min)
  if (max !== null) query = query.lte('price_from', max)

  const from = (Math.max(1, page) - 1) * pageSize
  const { data, error, count } = await query.range(from, from + pageSize - 1)
  if (error) throw error
  return { items: (data ?? []) as Service[], total: count ?? 0 }
}

export async function fetchDeals(
  city: string,
  filters: FeedFilters,
  page = 1,
  pageSize = FEED_PAGE_SIZE,
): Promise<FeedPage<LocalDeal>> {
  const sb = getSupabase()
  let query = sb
    .from('local_deals')
    .select('*', { count: 'exact' })
    .eq('is_active', true)
    .or(`valid_until.is.null,valid_until.gte.${todayIso()}`)
    .order('is_promoted', { ascending: false })
    .order('sort_at', { ascending: false })
    .order('id', { ascending: false })

  // Акции сетей действуют по всей стране - показываем их в любом городе.
  if (city && city !== ALL_CITIES) query = query.or(`city.eq."${city}",city.eq."${ALL_CITIES}"`)

  const q = sanitizeSearch(filters.q)
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,place_name.ilike.%${q}%`)
  if (filters.category) query = query.eq('category', filters.category)
  if (filters.freshOnly) query = query.gte('created_at', freshSince())

  const from = (Math.max(1, page) - 1) * pageSize
  const { data, error, count } = await query.range(from, from + pageSize - 1)
  if (error) throw error
  return { items: (data ?? []) as LocalDeal[], total: count ?? 0 }
}

export interface ListingCounts {
  total: number
  apartments: number
  sale: number
  daily: number
  long: number
  houses: number
  masters: number
  services: number
  jobs: number
  deals: number
}

let countsCache: { at: number; value: ListingCounts } | null = null

/** Количество активных объявлений по разделам - для счётчика в футере. */
export interface CityCount {
  city: string
  total: number
}

let cityCountsCache: { at: number; value: CityCount[] } | null = null

/** Сколько активных объявлений в каждом городе - для подвала и страницы городов. */
export async function fetchCityCounts(): Promise<CityCount[]> {
  if (cityCountsCache && Date.now() - cityCountsCache.at < 5 * 60 * 1000) return cityCountsCache.value
  const sb = getSupabase()
  const { data, error } = await sb.rpc('city_counts')
  if (error) throw error
  const value = ((data ?? []) as CityCount[]).map((row) => ({ city: row.city, total: Number(row.total) }))
  cityCountsCache = { at: Date.now(), value }
  return value
}

export interface SiteStats {
  total: number
  newDay: number
  newWeek: number
}

let siteStatsCache: { at: number; value: SiteStats } | null = null

/** Общие счётчики сайта: сколько всего объявлений и сколько появилось за сутки. */
export async function fetchSiteStats(): Promise<SiteStats> {
  if (siteStatsCache && Date.now() - siteStatsCache.at < 2 * 60 * 1000) return siteStatsCache.value
  const sb = getSupabase()
  const { data, error } = await sb.rpc('site_stats')
  if (error) throw error
  const row = ((data ?? []) as Record<string, unknown>[])[0] ?? {}
  const value: SiteStats = {
    total: Number(row.total ?? 0),
    newDay: Number(row.new_day ?? 0),
    newWeek: Number(row.new_week ?? 0),
  }
  siteStatsCache = { at: Date.now(), value }
  return value
}

export interface CityStats {
  city: string
  flats: number
  rentLong: number
  rentDaily: number
  sale: number
  houses: number
  masters: number
  services: number
  jobs: number
  deals: number
  minLongPrice: number | null
  minDailyPrice: number | null
  newDay: number
  newWeek: number
}

let cityStatsCache: { at: number; value: CityStats[] } | null = null

/** Разбивка объявлений по городу: аренда, продажа, мастера, услуги, вакансии. */
export async function fetchCityStats(): Promise<CityStats[]> {
  if (cityStatsCache && Date.now() - cityStatsCache.at < 5 * 60 * 1000) return cityStatsCache.value
  const sb = getSupabase()
  const { data, error } = await sb.rpc('city_stats')
  if (error) throw error
  const value = ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    city: String(row.city),
    flats: Number(row.flats ?? 0),
    rentLong: Number(row.rent_long ?? 0),
    rentDaily: Number(row.rent_daily ?? 0),
    sale: Number(row.sale ?? 0),
    houses: Number(row.houses ?? 0),
    masters: Number(row.masters ?? 0),
    services: Number(row.services ?? 0),
    jobs: Number(row.jobs ?? 0),
    deals: Number(row.deals ?? 0),
    minLongPrice: row.min_long_price == null ? null : Number(row.min_long_price),
    minDailyPrice: row.min_daily_price == null ? null : Number(row.min_daily_price),
    newDay: Number(row.new_day ?? 0),
    newWeek: Number(row.new_week ?? 0),
  }))
  cityStatsCache = { at: Date.now(), value }
  return value
}

export async function fetchListingCounts(): Promise<ListingCounts> {
  if (countsCache && Date.now() - countsCache.at < 60 * 1000) return countsCache.value

  const sb = getSupabase()
  const count = (
    table: string,
    section?: 'repair' | 'other',
    narrow?: (query: any) => any,
  ) => {
    let query = sb.from(table).select('*', { count: 'exact', head: true }).eq('is_active', true)
    if (table !== 'local_deals') query = query.or(HAS_CONTACT)
    if (section) query = query.eq('section', section)
    if (narrow) query = narrow(query)
    if (table === 'local_deals') query = query.or(`valid_until.is.null,valid_until.gte.${todayIso()}`)
    return query
  }

  const [apartments, sale, daily, long, houses, masters, services, jobs, deals] = await Promise.all([
    count('apartments'),
    count('apartments', undefined, (q) => q.eq('deal_type', 'sale')),
    count('apartments', undefined, (q) => q.eq('deal_type', 'rent_daily').eq('property_type', 'apartment')),
    count('apartments', undefined, (q) => q.eq('deal_type', 'rent_long')),
    count('apartments', undefined, (q) => q.eq('property_type', 'house')),
    count('services', 'repair'),
    count('services', 'other', (q) => q.eq('is_job', false)),
    count('services', undefined, (q) => q.eq('is_job', true)),
    count('local_deals'),
  ])
  const pick = (result: { count: number | null; error: unknown }) => {
    if (result.error) throw result.error
    return result.count ?? 0
  }

  const value: ListingCounts = {
    apartments: pick(apartments),
    sale: pick(sale),
    daily: pick(daily),
    long: pick(long),
    houses: pick(houses),
    masters: pick(masters),
    services: pick(services),
    jobs: pick(jobs),
    deals: pick(deals),
    total: 0,
  }
  value.total = value.apartments + value.masters + value.services + value.jobs + value.deals
  countsCache = { at: Date.now(), value }
  return value
}

/** Свежие объявления всех разделов - для главной страницы. */
export async function fetchLatestEntries(city: string, limit: number): Promise<FeedEntry[]> {
  const sb = getSupabase()
  const take = Math.max(1, limit)
  const newest = (table: string, extra?: (query: any) => any) => {
    let query = sb.from(table).select('*').eq('is_active', true).or(HAS_CONTACT)
    if (extra) query = extra(query)
    return cityFilter(query, city)
      .order('is_promoted', { ascending: false })
      .order('sort_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(take)
  }

  // Акции на главную не выводим: там только объявления, акции живут в своём разделе.
  const [apartments, masters, services] = await Promise.all([
    newest('apartments'),
    newest('services', (query) => query.eq('section', 'repair')),
    newest('services', (query) => query.eq('section', 'other')),
  ])

  const entries: FeedEntry[] = [
    ...((apartments.data ?? []) as Apartment[]).map((item) => ({ kind: 'apartment' as const, item })),
    ...((masters.data ?? []) as Service[]).map((item) => ({ kind: 'service' as const, item })),
    ...((services.data ?? []) as Service[]).map((item) => ({ kind: 'service' as const, item })),
  ]

  return sortEntries(entries, 'new').slice(0, take)
}

export function sortEntries(
  entries: FeedEntry[],
  sort: FeedFilters['sort'],
  near?: LatLng | null,
): FeedEntry[] {
  if (sort === 'near' && near) {
    const distance = (entry: FeedEntry) =>
      hasCoords(entry.item)
        ? distanceKm(near, { lat: entry.item.lat as number, lng: entry.item.lng as number })
        : Number.POSITIVE_INFINITY
    return [...entries].sort((a, b) => distance(a) - distance(b))
  }
  const weight = (entry: FeedEntry) => (isPromoted(entry.item) ? 1 : 0)
  return [...entries].sort((a, b) => {
    const promo = weight(b) - weight(a)
    if (promo !== 0) return promo

    if (sort === 'price_asc' || sort === 'price_desc') {
      const pa = sortPriceOf(a)
      const pb = sortPriceOf(b)
      if (pa !== null && pb !== null && pa !== pb) {
        return sort === 'price_asc' ? pa - pb : pb - pa
      }
      if (pa === null && pb !== null) return 1
      if (pb === null && pa !== null) return -1
    }

    if (sort === 'rating') {
      const diff = ratingOf(b) - ratingOf(a)
      if (diff !== 0) return diff
    }

    const aTime = new Date(a.item.sort_at ?? a.item.created_at).getTime()
    const bTime = new Date(b.item.sort_at ?? b.item.created_at).getTime()
    return bTime - aTime
  })
}

/** Вставляет рекламную карточку после каждых `every` объявлений. */
export function interleaveAds(
  entries: FeedEntry[],
  ads: Ad[],
  every = 5,
): Array<FeedEntry | { kind: 'ad'; item: Ad }> {
  if (!ads.length || !entries.length) return entries
  const rows: Array<FeedEntry | { kind: 'ad'; item: Ad }> = []
  let adIndex = 0
  entries.forEach((entry, index) => {
    rows.push(entry)
    if ((index + 1) % every === 0) {
      rows.push({ kind: 'ad', item: ads[adIndex % ads.length] })
      adIndex += 1
    }
  })
  return rows
}

// ---------------------------------------------------------------------------
// Ads & stories
// ---------------------------------------------------------------------------

function activeAdsQuery() {
  const sb = getSupabase()
  const now = new Date().toISOString()
  return sb
    .from('ads')
    .select('*')
    .eq('is_active', true)
    .or(`expires_at.is.null,expires_at.gt.${now}`)
    .order('created_at', { ascending: false })
}

export async function fetchStories(city: string): Promise<Ad[]> {
  let query = activeAdsQuery().eq('ad_type', 'story').eq('target_tab', 'all')
  if (city && city !== ALL_CITIES) query = query.in('city', [city, ALL_CITIES])
  const { data, error } = await query.limit(30)
  if (error) throw error
  return ((data ?? []) as Ad[]).filter(isAdActive)
}

export async function fetchFeedAds(tab: TabKey, city: string): Promise<Ad[]> {
  let query = activeAdsQuery().eq('ad_type', 'feed').in('target_tab', [tab, 'all'])
  if (city && city !== ALL_CITIES) query = query.in('city', [city, ALL_CITIES])
  const { data, error } = await query.limit(20)
  if (error) throw error
  return ((data ?? []) as Ad[]).filter(isAdActive)
}

/**
 * Баннеры живут в тех же ads: место хранится в target_tab (home - над лентой, deals - левая колонка,
 * feed - между объявлениями, footer - под лентой). Так обходимся без новой колонки в базе.
 */
export const BANNER_SLOTS: Record<BannerSlot, string> = {
  top: 'home',
  side: 'deals',
  feed: 'feed',
  bottom: 'footer',
}

export function bannerSlotOf(ad: Ad): BannerSlot | null {
  if (ad.ad_type !== 'story') return null
  const slots = Object.keys(BANNER_SLOTS) as BannerSlot[]
  return slots.find((slot) => BANNER_SLOTS[slot] === ad.target_tab) ?? null
}

/** HTML-баннеры хранят код в description с префиксом, чтобы отличать от обычного текста. */
const BANNER_HTML_PREFIX = 'html:'

export function bannerHtmlOf(ad: Ad): string | null {
  if (!bannerSlotOf(ad)) return null
  const value = ad.description ?? ''
  return value.startsWith(BANNER_HTML_PREFIX) ? value.slice(BANNER_HTML_PREFIX.length) : null
}

export async function fetchBanner(slot: BannerSlot, city: string): Promise<Ad | null> {
  let query = activeAdsQuery().eq('ad_type', 'story').eq('target_tab', BANNER_SLOTS[slot])
  if (city && city !== ALL_CITIES) query = query.in('city', [city, ALL_CITIES])
  const { data, error } = await query.limit(5)
  if (error) throw error
  return ((data ?? []) as Ad[]).find(isAdActive) ?? null
}

export async function registerAdClick(adId: string): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.rpc('increment_ad_clicks', { ad_id: adId })
  if (error) console.warn('ad click not counted:', error.message)
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export async function fetchReviews(itemType: ItemType, itemId: string): Promise<Review[]> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('reviews')
    .select('*')
    .eq('item_type', itemType)
    .eq('item_id', itemId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data ?? []) as Review[]
}

export async function hasConversationWith(peerId: string): Promise<boolean> {
  const sb = getSupabase()
  const {
    data: { user },
  } = await sb.auth.getUser()
  if (!user || !peerId) return false
  const { count, error } = await sb
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .or(
      `and(from_user.eq.${user.id},to_user.eq.${peerId}),and(from_user.eq.${peerId},to_user.eq.${user.id})`,
    )
  if (error) throw error
  return (count ?? 0) > 0
}

export async function submitReview(params: {
  itemType: ItemType
  itemId: string
  rating: number
  comment: string
  userId: string
  authorName: string
}): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('reviews').upsert(
    {
      user_id: params.userId,
      item_type: params.itemType,
      item_id: params.itemId,
      rating: params.rating,
      comment: params.comment.trim() || null,
      author_name: params.authorName,
    },
    { onConflict: 'user_id,item_type,item_id' },
  )
  if (error) throw error
}

export interface ModerationItem {
  kind: ItemType
  id: string
  title: string
  city: string
  created_at: string
  is_active: boolean
  ai_status: 'ok' | 'suspect' | 'spam' | 'offtopic' | null
  ai_reason: string | null
}

const MODERATION_TABLES: Record<ItemType, 'apartments' | 'services' | 'local_deals'> = {
  apartment: 'apartments',
  service: 'services',
  deal: 'local_deals',
}

/** Сначала объявления с замечаниями модели, потом новые от пользователей. */
export async function fetchModerationQueue(limit = 60): Promise<ModerationItem[]> {
  const sb = getSupabase()
  const kinds: ItemType[] = ['apartment', 'service', 'deal']
  const columns = 'id, title, city, created_at, is_active, ai_status, ai_reason'

  const load = async (kind: ItemType, flagged: boolean) => {
    let query = sb.from(MODERATION_TABLES[kind]).select(columns).eq('is_active', true)
    query = flagged
      ? query.in('ai_status', ['suspect', 'spam', 'offtopic'])
      : query.is('ai_status', null).is('source', null)
    const { data, error } = await query.order('created_at', { ascending: false }).limit(limit)
    if (error) throw error
    return ((data ?? []) as Omit<ModerationItem, 'kind'>[]).map((row) => ({ ...row, kind }))
  }

  const [flagged, unchecked] = await Promise.all([
    Promise.all(kinds.map((kind) => load(kind, true))),
    Promise.all(kinds.map((kind) => load(kind, false))),
  ])

  const sortByDate = (a: ModerationItem, b: ModerationItem) =>
    new Date(b.created_at).getTime() - new Date(a.created_at).getTime()

  return [...flagged.flat().sort(sortByDate), ...unchecked.flat().sort(sortByDate)].slice(0, limit)
}

export async function setModerationStatus(
  kind: ItemType,
  id: string,
  status: 'ok' | 'suspect' | 'spam' | 'offtopic',
): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb
    .from(MODERATION_TABLES[kind])
    .update({ ai_status: status, ai_checked_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function replyToReview(reviewId: string, reply: string): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb
    .from('reviews')
    .update({ reply: reply.trim() || null, replied_at: reply.trim() ? new Date().toISOString() : null })
    .eq('id', reviewId)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Bookmarks
// ---------------------------------------------------------------------------

export async function fetchBookmarks(userId: string): Promise<Bookmark[]> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('bookmarks')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Bookmark[]
}

export async function addBookmark(userId: string, itemType: ItemType, itemId: string): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb
    .from('bookmarks')
    .upsert(
      { user_id: userId, item_type: itemType, item_id: itemId },
      { onConflict: 'user_id,item_type,item_id' },
    )
  if (error) throw error
}

export async function removeBookmark(userId: string, itemType: ItemType, itemId: string): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb
    .from('bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('item_type', itemType)
    .eq('item_id', itemId)
  if (error) throw error
}

export async function syncBookmarks(
  userId: string,
  items: Array<{ item_type: ItemType; item_id: string }>,
): Promise<void> {
  if (!items.length) return
  const sb = getSupabase()
  const { error } = await sb
    .from('bookmarks')
    .upsert(
      items.map((item) => ({ user_id: userId, item_type: item.item_type, item_id: item.item_id })),
      { onConflict: 'user_id,item_type,item_id', ignoreDuplicates: true },
    )
  if (error) throw error
}

export async function fetchEntriesByIds(
  bookmarks: Array<{ item_type: ItemType; item_id: string }>,
): Promise<FeedEntry[]> {
  const sb = getSupabase()
  const ids = (type: ItemType) => bookmarks.filter((b) => b.item_type === type).map((b) => b.item_id)
  const apartmentIds = ids('apartment')
  const serviceIds = ids('service')
  const dealIds = ids('deal')

  const [apartments, services, deals] = await Promise.all([
    apartmentIds.length
      ? sb.from('apartments').select('*').in('id', apartmentIds)
      : Promise.resolve({ data: [], error: null }),
    serviceIds.length
      ? sb.from('services').select('*').in('id', serviceIds)
      : Promise.resolve({ data: [], error: null }),
    dealIds.length
      ? sb.from('local_deals').select('*').in('id', dealIds)
      : Promise.resolve({ data: [], error: null }),
  ])

  const entries: FeedEntry[] = []
  ;((apartments.data ?? []) as Apartment[]).forEach((item) => entries.push({ kind: 'apartment', item }))
  ;((services.data ?? []) as Service[]).forEach((item) => entries.push({ kind: 'service', item }))
  ;((deals.data ?? []) as LocalDeal[]).forEach((item) => entries.push({ kind: 'deal', item }))

  const order = new Map(bookmarks.map((b, index) => [`${b.item_type}:${b.item_id}`, index]))
  const key = (entry: FeedEntry) =>
    `${entry.kind === 'apartment' ? 'apartment' : entry.kind === 'service' ? 'service' : 'deal'}:${entry.item.id}`
  return entries.sort((a, b) => (order.get(key(a)) ?? 0) - (order.get(key(b)) ?? 0))
}

// ---------------------------------------------------------------------------
// Listings: create / update / my / admin
// ---------------------------------------------------------------------------

export type ListingKind = 'apartment' | 'repair' | 'service' | 'deal'

export interface ListingInput {
  kind: ListingKind
  dealType?: 'sale' | 'rent_daily' | 'rent_long'
  propertyType?: 'apartment' | 'house'
  isJob?: boolean
  title: string
  description: string
  city: string
  district?: string
  address?: string
  placeName?: string
  websiteUrl?: string
  category?: string
  rooms?: number | null
  price?: number | null
  priceUnit?: string
  priceList?: PriceRow[]
  area?: number | null
  floor?: number | null
  totalFloors?: number | null
  experienceYears?: number | null
  discount?: string
  validUntil?: string | null
  photos: string[]
  contacts: ContactSet
  autoReply?: string | null
  lat?: number | null
  lng?: number | null
}

export function itemTypeFor(kind: ListingKind): ItemType {
  if (kind === 'apartment') return 'apartment'
  if (kind === 'deal') return 'deal'
  return 'service'
}

export function tableFor(kind: ListingKind): 'apartments' | 'services' | 'local_deals' {
  if (kind === 'apartment') return 'apartments'
  if (kind === 'deal') return 'local_deals'
  return 'services'
}

function basePayload(input: ListingInput, userId: string) {
  return {
    owner_id: userId,
    title: input.title.trim(),
    description: input.description.trim(),
    city: input.city,
    address: input.address?.trim() || null,
    photos: input.photos,
    contact_name: input.contacts.contact_name?.trim() || null,
    contact_phone: input.contacts.contact_phone?.trim() || null,
    contact_telegram: input.contacts.contact_telegram?.trim() || null,
    contact_viber: input.contacts.contact_viber?.trim() || null,
    contact_instagram: input.contacts.contact_instagram?.trim() || null,
    contact_email: input.contacts.contact_email?.trim() || null,
    contact_whatsapp: input.contacts.contact_whatsapp?.trim() || null,
  }
}

export function cleanPriceList(rows?: PriceRow[] | null): PriceRow[] {
  if (!rows?.length) return []
  return rows
    .map((row) => {
      const title = row.title.trim().slice(0, 80)
      const price = row.price != null && Number.isFinite(row.price) && row.price > 0 ? Math.round(row.price) : null
      return {
        title,
        price: row.free ? null : price,
        unit: row.unit,
        from: row.free ? false : row.from,
        free: row.free,
      }
    })
    .filter((row) => row.title.length >= 2 && (row.free || row.price !== null))
    .slice(0, 10)
}

function payloadFor(input: ListingInput, userId: string) {
  const base = {
    ...basePayload(input, userId),
    auto_reply: input.autoReply?.trim() || null,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
  }
  if (input.kind === 'apartment') {
    return {
      ...base,
      district: input.district?.trim() || null,
      rooms: input.rooms ?? null,
      price: input.price ?? 0,
      price_unit:
        input.priceUnit === 'day' ? 'day' : input.priceUnit === 'total' ? 'total' : 'month',
      deal_type: input.dealType ?? (input.priceUnit === 'day' ? 'rent_daily' : 'rent_long'),
      property_type: input.propertyType ?? 'apartment',
      area: input.area ?? null,
      floor: input.floor ?? null,
      total_floors: input.totalFloors ?? null,
    }
  }
  if (input.kind === 'deal') {
    return {
      ...base,
      category: input.category || 'services',
      place_name: input.placeName?.trim() || null,
      website_url: input.websiteUrl?.trim() || null,
      discount: input.discount?.trim() || null,
      valid_until: input.validUntil || null,
    }
  }
  const serviceUnits = ['hour', 'm2', 'job', 'visit', 'day']
  const serviceUnit = serviceUnits.includes(input.priceUnit || '') ? (input.priceUnit as string) : 'job'
  return {
    ...base,
    section: input.kind === 'repair' ? 'repair' : 'other',
    is_job: input.isJob ?? false,
    category: input.category || 'other',
    price_from: input.price ?? null,
    price_unit: serviceUnit,
    price_list: cleanPriceList(input.priceList),
    experience_years: input.experienceYears ?? null,
  }
}

export async function createListing(input: ListingInput, userId: string): Promise<string> {
  const sb = getSupabase()
  const table = tableFor(input.kind)
  // Формы строк различаются по таблицам, а сгенерированных Database-типов нет.
  const values = payloadFor(input, userId) as Record<string, unknown>
  const { data, error } = await sb.from(table).insert(values as never).select('id').single()
  if (error) throw error
  return (data as { id: string }).id
}

export async function updateListing(id: string, input: ListingInput, userId: string): Promise<void> {
  const sb = getSupabase()
  const table = tableFor(input.kind)
  const values = payloadFor(input, userId) as Record<string, unknown>
  const { error } = await sb.from(table).update(values as never).eq('id', id)
  if (error) throw error
}

/** Снятые объявления отдаются функцией без контактов: прямого чтения таблицы у них нет. */
export async function fetchListing(
  kind: ListingKind,
  id: string,
): Promise<Apartment | Service | LocalDeal | null> {
  const sb = getSupabase()
  const { data, error } = await sb.from(tableFor(kind)).select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (data) return data as Apartment | Service | LocalDeal

  const archived = await sb.rpc('public_archived_listing', { p_kind: itemTypeFor(kind), p_id: id })
  if (archived.error) return null
  return (archived.data as Apartment | Service | LocalDeal | null) ?? null
}

export async function fetchMyEntries(userId: string): Promise<FeedEntry[]> {
  const sb = getSupabase()
  const [apartments, services, deals] = await Promise.all([
    sb.from('apartments').select('*').eq('owner_id', userId).eq('is_active', true).order('created_at', { ascending: false }),
    sb.from('services').select('*').eq('owner_id', userId).eq('is_active', true).order('created_at', { ascending: false }),
    sb.from('local_deals').select('*').eq('owner_id', userId).eq('is_active', true).order('created_at', { ascending: false }),
  ])
  const error = apartments.error || services.error || deals.error
  if (error) throw error

  const entries: FeedEntry[] = []
  ;((apartments.data ?? []) as Apartment[]).forEach((item) => entries.push({ kind: 'apartment', item }))
  ;((services.data ?? []) as Service[]).forEach((item) => entries.push({ kind: 'service', item }))
  ;((deals.data ?? []) as LocalDeal[]).forEach((item) => entries.push({ kind: 'deal', item }))
  return entries.sort((a, b) => new Date(b.item.created_at).getTime() - new Date(a.item.created_at).getTime())
}

export async function fetchSellerEntries(ownerId: string): Promise<FeedEntry[]> {
  const sb = getSupabase()
  const [apartments, services, deals] = await Promise.all([
    sb.from('apartments').select('*').eq('owner_id', ownerId).eq('is_active', true).order('sort_at', { ascending: false }).limit(40),
    sb.from('services').select('*').eq('owner_id', ownerId).eq('is_active', true).order('created_at', { ascending: false }).limit(40),
    sb.from('local_deals').select('*').eq('owner_id', ownerId).eq('is_active', true).order('created_at', { ascending: false }).limit(40),
  ])
  const error = apartments.error || services.error || deals.error
  if (error) throw error

  const entries: FeedEntry[] = []
  ;((apartments.data ?? []) as Apartment[]).forEach((item) => entries.push({ kind: 'apartment', item }))
  ;((services.data ?? []) as Service[]).forEach((item) => entries.push({ kind: 'service', item }))
  ;((deals.data ?? []) as LocalDeal[]).forEach((item) => entries.push({ kind: 'deal', item }))
  return entries.sort((a, b) => new Date(b.item.created_at).getTime() - new Date(a.item.created_at).getTime())
}

export async function fetchReviewsFor(ids: string[]): Promise<Review[]> {
  if (!ids.length) return []
  const sb = getSupabase()
  const { data, error } = await sb
    .from('reviews')
    .select('*')
    .in('item_id', ids)
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) throw error
  return (data ?? []) as Review[]
}

export async function setListingActive(kind: ListingKind, id: string, active: boolean): Promise<void> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from(tableFor(kind))
    .update({ is_active: active, archived_at: active ? null : new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Нет прав на изменение объявления: подтвердите вход в админку')
}

/** Объявление не удаляем, а переносим в архив: страница остаётся, контакты скрываются. */
export async function deleteListing(kind: ListingKind, id: string): Promise<void> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from(tableFor(kind))
    .update({ is_active: false, archived_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Нет прав на удаление объявления: подтвердите вход в админку')
}

export async function promoteListing(kind: ListingKind, id: string, days: number): Promise<void> {
  const sb = getSupabase()
  const promotedUntil = days > 0 ? new Date(Date.now() + days * 86400000).toISOString() : null
  const { data, error } = await sb
    .from(tableFor(kind))
    .update({ is_promoted: days > 0, promoted_until: promotedUntil })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Нет прав на закреп: подтвердите вход в админку')
}

/** Продление срока автором: поднимать в ленте может только админ. */
export async function renewListing(kind: ListingKind, id: string): Promise<string | null> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('renew_listing', { p_kind: itemTypeFor(kind), p_id: id })
  if (error) throw error
  return (data as string | null) ?? null
}

export async function bumpListing(kind: ListingKind, id: string): Promise<void> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from(tableFor(kind))
    .update({ bumped_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Нет прав на поднятие: подтвердите вход в админку')
}

export interface ListingStats {
  views: number
  calls: number
  saved: number
  messages: number
  expires_at: string | null
  bumped_at: string | null
}

/** Просмотры, звонки, избранное и срок публикации - только для автора и админа. */
export async function fetchListingStats(kind: ListingKind, id: string): Promise<ListingStats | null> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('listing_stats', { p_kind: itemTypeFor(kind), p_id: id })
  if (error) throw error
  const stats = data as ListingStats | null
  return stats && Object.keys(stats).length > 0 ? stats : null
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

export interface AnalyticsTotals {
  site_views: number
  listing_views: number
  contact_clicks: number
  visitors: number
  events: number
}

export interface AnalyticsPoint {
  bucket: string
  site_views: number
  listing_views: number
  contact_clicks: number
  visitors: number
}

export interface AnalyticsTopListing {
  kind: ListingKind
  id: string
  title: string | null
  city: string | null
  views: number
  clicks: number
}

export interface AnalyticsSummary {
  from: string
  to: string
  bucket: 'day' | 'week' | 'month'
  totals: AnalyticsTotals
  series: AnalyticsPoint[]
  by_kind: Array<{ kind: string; views: number }>
  by_city: Array<{ city: string; views: number }>
  top_listings: AnalyticsTopListing[]
  new_listings: number
  new_users: number
}

export async function fetchAnalytics(from: Date, to: Date, bucket: 'day' | 'week' | 'month'): Promise<AnalyticsSummary> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('analytics_summary', {
    p_from: from.toISOString(),
    p_to: to.toISOString(),
    p_bucket: bucket,
  })
  if (error) throw error
  return data as AnalyticsSummary
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

export async function uploadListingImage(file: File, userId: string): Promise<string> {
  const sb = getSupabase()
  const blob = await compressImage(file)
  const name = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
  const { error } = await sb.storage.from(STORAGE_BUCKET).upload(name, blob, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw error
  return sb.storage.from(STORAGE_BUCKET).getPublicUrl(name).data.publicUrl
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export async function fetchAllContent(search: string): Promise<FeedEntry[]> {
  const sb = getSupabase()
  const q = sanitizeSearch(search)
  const applySearch = (query: any, columns: string[]) => {
    if (!q) return query
    return query.or(columns.map((column) => `${column}.ilike.%${q}%`).join(','))
  }

  const [apartments, services, deals] = await Promise.all([
    applySearch(
      sb.from('apartments').select('*').order('created_at', { ascending: false }).limit(ADMIN_LIMIT),
      ['title', 'city', 'district'],
    ),
    applySearch(
      sb.from('services').select('*').order('created_at', { ascending: false }).limit(ADMIN_LIMIT),
      ['title', 'city', 'category'],
    ),
    applySearch(
      sb.from('local_deals').select('*').order('created_at', { ascending: false }).limit(ADMIN_LIMIT),
      ['title', 'city', 'place_name'],
    ),
  ])

  const error = apartments.error || services.error || deals.error
  if (error) throw error

  const entries: FeedEntry[] = []
  ;((apartments.data ?? []) as Apartment[]).forEach((item) => entries.push({ kind: 'apartment', item }))
  ;((services.data ?? []) as Service[]).forEach((item) => entries.push({ kind: 'service', item }))
  ;((deals.data ?? []) as LocalDeal[]).forEach((item) => entries.push({ kind: 'deal', item }))
  return entries.sort((a, b) => new Date(b.item.created_at).getTime() - new Date(a.item.created_at).getTime())
}

export async function fetchAdsAdmin(): Promise<Ad[]> {
  const sb = getSupabase()
  const { data, error } = await sb.from('ads').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Ad[]
}

export interface AdInput {
  title: string
  description: string
  image_url: string | null
  ad_type: 'story' | 'feed'
  target_tab: TabKey | 'all'
  banner_slot?: BannerSlot | null
  html?: string | null
  city: string
  link_url: string | null
  days: number
}

export async function createAd(input: AdInput, userId: string): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('ads').insert({
    title: input.title.trim(),
    description: input.html ? BANNER_HTML_PREFIX + input.html : input.description.trim(),
    image_url: input.image_url,
    ad_type: input.banner_slot ? 'story' : input.ad_type,
    target_tab: input.banner_slot ? BANNER_SLOTS[input.banner_slot] : input.ad_type === 'feed' ? input.target_tab : 'all',
    city: input.city,
    link_url: input.link_url,
    expires_at: input.days > 0 ? new Date(Date.now() + input.days * 86400000).toISOString() : null,
    created_by: userId,
  })
  if (error) throw error
}

export async function updateAd(id: string, input: AdInput): Promise<void> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('ads')
    .update({
      title: input.title.trim(),
      description: input.html ? BANNER_HTML_PREFIX + input.html : input.description.trim(),
      image_url: input.image_url,
      ad_type: input.banner_slot ? 'story' : input.ad_type,
      target_tab: input.banner_slot ? BANNER_SLOTS[input.banner_slot] : input.ad_type === 'feed' ? input.target_tab : 'all',
      city: input.city,
      link_url: input.link_url,
      expires_at: input.days > 0 ? new Date(Date.now() + input.days * 86400000).toISOString() : null,
    })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Нет прав на изменение рекламы: подтвердите вход в админку')
}

export async function deleteAd(id: string): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('ads').delete().eq('id', id)
  if (error) throw error
}

export async function toggleAd(id: string, active: boolean): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('ads').update({ is_active: active }).eq('id', id)
  if (error) throw error
}

export interface AdminStats {
  apartments: number
  services: number
  deals: number
  users: number
  reviews: number
  ads: number
  ad_clicks: number
  by_city: Array<{ city: string; count: number }>
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('admin_stats')
  if (error) throw error
  return data as AdminStats
}

export async function fetchProfiles(): Promise<Profile[]> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) throw error
  return (data ?? []) as Profile[]
}


// ---------------------------------------------------------------------------
// Site settings & profile
// ---------------------------------------------------------------------------

export async function fetchSiteSettings(): Promise<SiteSettings | null> {
  const sb = getSupabase()
  const { data, error } = await sb.from('site_settings').select('*').eq('id', 'main').maybeSingle()
  if (error) throw error
  return (data as SiteSettings | null) ?? null
}

export async function saveSiteSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('site_settings')
    .upsert({ id: 'main', ...patch, updated_at: new Date().toISOString() }, { onConflict: 'id' })
    .select('*')
    .single()
  if (error) throw error
  return data as SiteSettings
}

export async function fetchIntegrationSettings(): Promise<IntegrationSettings | null> {
  const sb = getSupabase()
  const { data, error } = await sb.from('integration_settings').select('*').eq('id', 'main').maybeSingle()
  if (error) throw error
  return (data as IntegrationSettings | null) ?? null
}

export async function saveIntegrationSettings(
  patch: Partial<IntegrationSettings>,
): Promise<IntegrationSettings> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('integration_settings')
    .upsert({ id: 'main', ...patch, updated_at: new Date().toISOString() }, { onConflict: 'id' })
    .select('*')
    .single()
  if (error) throw error
  return data as IntegrationSettings
}

export async function sendTelegramTest(token: string, channel: string): Promise<void> {
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: channel,
      text: 'Avizo BY: проверка связи. Автопостинг настроен верно.',
    }),
  })
  const payload = (await response.json().catch(() => null)) as { ok?: boolean; description?: string } | null
  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.description || `Telegram ответил кодом ${response.status}`)
  }
}

export async function fetchSimilarListings(
  kind: ListingKind,
  city: string,
  excludeId: string,
  limit = 4,
): Promise<FeedEntry[]> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from(tableFor(kind))
    .select('*')
    .eq('is_active', true)
    .eq('city', city)
    .neq('id', excludeId)
    .order('sort_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  const rows = (data ?? []) as (Apartment | Service | LocalDeal)[]
  const entryKind: FeedEntry['kind'] = kind === 'apartment' ? 'apartment' : kind === 'deal' ? 'deal' : 'service'
  return rows.map((item) => ({ kind: entryKind, item }) as FeedEntry)
}

export async function uploadAvatar(file: File, userId: string): Promise<string> {
  const sb = getSupabase()
  const blob = await compressImage(file, 320, 0.8)
  const name = `${userId}/avatar-${Date.now()}.jpg`
  const { error } = await sb.storage.from(AVATARS_BUCKET).upload(name, blob, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: true,
  })
  if (error) throw error
  return sb.storage.from(AVATARS_BUCKET).getPublicUrl(name).data.publicUrl
}

export async function fetchMasterWorks(serviceId: string): Promise<MasterWork[]> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('master_works')
    .select('*')
    .eq('service_id', serviceId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })
    .limit(24)
  if (error) throw error
  return (data ?? []) as MasterWork[]
}

export async function addMasterWork(params: {
  serviceId: string
  ownerId: string
  imageUrl: string
  caption?: string
}): Promise<MasterWork> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('master_works')
    .insert({
      service_id: params.serviceId,
      owner_id: params.ownerId,
      image_url: params.imageUrl,
      caption: (params.caption ?? '').slice(0, 160),
    })
    .select('*')
    .single()
  if (error) throw error
  return data as MasterWork
}

export async function deleteMasterWork(id: string): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('master_works').delete().eq('id', id)
  if (error) throw error
}

export async function uploadWorkPhoto(file: File, userId: string): Promise<string> {
  const sb = getSupabase()
  const blob = await compressImage(file)
  const name = `${userId}/works/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
  const { error } = await sb.storage.from(STORAGE_BUCKET).upload(name, blob, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) throw error
  return sb.storage.from(STORAGE_BUCKET).getPublicUrl(name).data.publicUrl
}

export async function submitReport(params: {
  itemType: ItemType
  itemId: string
  reason: ReportReason
  comment: string
  userId: string
}): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('reports').upsert(
    {
      reporter_id: params.userId,
      item_type: params.itemType,
      item_id: params.itemId,
      reason: params.reason,
      comment: params.comment.trim().slice(0, 600),
      status: 'new',
    },
    { onConflict: 'reporter_id,item_type,item_id' },
  )
  if (error) throw error
}

export async function deleteReport(id: string): Promise<void> {
  const { error } = await getSupabase().from('reports').delete().eq('id', id)
  if (error) throw error
}

export async function fetchReports(status: ReportStatus | 'all' | 'decided' = 'new'): Promise<Report[]> {
  const sb = getSupabase()
  let query = sb.from('reports').select('*').order('created_at', { ascending: false }).limit(200)
  if (status === 'decided') query = query.in('status', ['resolved', 'rejected'])
  else if (status !== 'all') query = query.eq('status', status)
  const { data, error } = await query
  if (error) throw error

  const reports = (data ?? []) as Report[]
  if (!reports.length) return reports

  const titles = new Map<string, string>()
  const reporterIds = [...new Set(reports.map((report) => report.reporter_id).filter(Boolean))] as string[]

  const byType: Record<ItemType, string[]> = { apartment: [], service: [], deal: [] }
  for (const report of reports) byType[report.item_type]?.push(report.item_id)

  const tables: [ItemType, string][] = [
    ['apartment', 'apartments'],
    ['service', 'services'],
    ['deal', 'local_deals'],
  ]
  await Promise.all(
    tables.map(async ([type, table]) => {
      const ids = [...new Set(byType[type])]
      if (!ids.length) return
      const { data: rows } = await sb.from(table).select('id, title').in('id', ids)
      for (const row of (rows ?? []) as { id: string; title: string }[]) titles.set(`${type}:${row.id}`, row.title)
    }),
  )

  const names = new Map<string, string | null>()
  if (reporterIds.length) {
    const { data: profiles } = await sb.from('profiles').select('id, full_name').in('id', reporterIds)
    for (const profile of (profiles ?? []) as { id: string; full_name: string | null }[]) {
      names.set(profile.id, profile.full_name)
    }
  }

  const activity = new Map<string, { replies: number; lastAt: string; byAdmin: boolean }>()
  const { data: messageRows } = await sb
    .from('report_messages')
    .select('report_id, by_admin, created_at')
    .in('report_id', reports.map((report) => report.id))
    .order('created_at', { ascending: true })
  for (const row of (messageRows ?? []) as { report_id: string; by_admin: boolean; created_at: string }[]) {
    const current = activity.get(row.report_id)
    activity.set(row.report_id, {
      replies: (current?.replies ?? 0) + 1,
      lastAt: row.created_at,
      byAdmin: row.by_admin,
    })
  }

  const decorated = reports.map((report) => {
    const stats = activity.get(report.id)
    return {
      ...report,
      item_title: titles.get(`${report.item_type}:${report.item_id}`) ?? null,
      reporter_name: report.reporter_id ? names.get(report.reporter_id) ?? null : null,
      replies: stats?.replies ?? 0,
      last_reply_at: stats?.lastAt ?? null,
      last_reply_by_admin: stats?.byAdmin ?? false,
    }
  })
  return decorated.sort((a, b) => {
    const aWaiting = a.replies ? !a.last_reply_by_admin : false
    const bWaiting = b.replies ? !b.last_reply_by_admin : false
    return aWaiting === bWaiting ? 0 : aWaiting ? -1 : 1
  })
}

export async function updateReport(id: string, patch: { status?: ReportStatus; admin_note?: string }): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('reports').update(patch).eq('id', id)
  if (error) throw error
}

export async function fetchAiSettings(): Promise<AiSettings | null> {
  const sb = getSupabase()
  const { data, error } = await sb.from('app_settings').select('*').eq('id', 1).maybeSingle()
  if (error) throw error
  return (data as AiSettings | null) ?? null
}

export async function saveAiSettings(patch: Partial<AiSettings>): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb.from('app_settings').update(patch).eq('id', 1)
  if (error) throw error
}

// --- Срок объявлений в админке -------------------------------------------

export interface ExpiringListing {
  id: string
  title: string
  city: string
  price: number
  priceUnit: string | null
  source: string | null
  expiresAt: string
  daysLeft: number
}

interface ExpiringRow {
  id: string
  title: string
  city: string
  price: number | string
  price_unit: string | null
  source: string | null
  expires_at: string
  total: number | string
}

/** Активные объявления, у которых срок истекает в ближайшие `days` дней. */
export async function fetchExpiringListings(
  page: number,
  perPage = 15,
  days = 30,
): Promise<{ items: ExpiringListing[]; total: number }> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('admin_expiring_listings', {
    p_days: days,
    p_limit: perPage,
    p_offset: Math.max(0, (page - 1) * perPage),
  })
  if (error) throw error
  const rows = (data ?? []) as ExpiringRow[]
  const now = Date.now()
  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      city: row.city,
      price: Number(row.price),
      priceUnit: row.price_unit,
      source: row.source,
      expiresAt: row.expires_at,
      daysLeft: Math.max(0, Math.ceil((new Date(row.expires_at).getTime() - now) / 86400000)),
    })),
    total: rows.length ? Number(rows[0].total) : 0,
  }
}

export async function renewListings(ids: string[]): Promise<number> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('admin_renew_listings', { p_ids: ids })
  if (error) throw error
  return Number(data ?? 0)
}

export async function archiveListings(ids: string[]): Promise<number> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('admin_archive_listings', { p_ids: ids })
  if (error) throw error
  return Number(data ?? 0)
}
