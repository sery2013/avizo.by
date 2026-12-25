export type TabKey = 'home' | 'masters' | 'services' | 'deals'
export type ItemType = 'apartment' | 'service' | 'deal'
export type AdType = 'story' | 'feed'
export type BannerSlot = 'top' | 'side' | 'feed' | 'bottom'

export interface Profile {
  id: string
  email: string | null
  full_name: string | null
  avatar_url: string | null
  phone: string | null
  phone_verified_at?: string | null
  telegram_chat_id?: number | null
  telegram_username?: string | null
  is_admin: boolean
  created_at: string
  blocked_at?: string | null
  blocked_reason?: string | null
}

export interface MergedSource {
  source: string
  url: string | null
  price: number | null
}

export interface Apartment {
  id: string
  owner_id: string
  title: string
  description: string
  city: string
  district: string | null
  address: string | null
  rooms: number | null
  price: number
  price_unit: 'month' | 'day' | 'total'
  deal_type: 'sale' | 'rent_daily' | 'rent_long'
  property_type: 'apartment' | 'house'
  area: number | null
  floor: number | null
  total_floors: number | null
  photos: string[]
  contact_name: string | null
  contact_phone: string | null
  contact_telegram: string | null
  contact_viber: string | null
  contact_instagram: string | null
  contact_email: string | null
  contact_whatsapp: string | null
  is_owner: boolean
  is_promoted: boolean
  promoted_until: string | null
  metro_station: string | null
  metro_minutes: number | null
  expires_at?: string | null
  bumped_at: string | null
  sort_at: string
  is_active: boolean
  archived_at: string | null
  views: number
  source: string | null
  source_id: string | null
  source_url: string | null
  merged_sources: MergedSource[]
  checked_at: string | null
  description_origin: string | null
  lat: number | null
  lng: number | null
  geo_accuracy: 'street' | 'city' | null
  created_at: string
  updated_at: string
}

export type PriceUnit = 'm2' | 'job' | 'hour' | 'visit' | 'day' | 'month' | 'item'

export interface PriceRow {
  title: string
  price: number | null
  unit: PriceUnit
  from: boolean
  free: boolean
}

export interface Service {
  id: string
  owner_id: string
  section: 'repair' | 'other'
  category: string
  title: string
  description: string
  city: string
  address: string | null
  price_from: number | null
  price_unit: 'hour' | 'm2' | 'job' | 'visit' | 'day' | 'month'
  price_list?: PriceRow[] | null
  is_job?: boolean
  experience_years: number | null
  photos: string[]
  contact_name: string | null
  contact_phone: string | null
  contact_telegram: string | null
  contact_viber: string | null
  contact_instagram: string | null
  contact_email: string | null
  contact_whatsapp: string | null
  rating: number
  reviews_count: number
  is_promoted: boolean
  promoted_until: string | null
  bumped_at: string | null
  sort_at: string
  is_active: boolean
  archived_at: string | null
  views: number
  source: string | null
  source_id: string | null
  source_url: string | null
  merged_sources: MergedSource[]
  checked_at: string | null
  description_origin: string | null
  lat: number | null
  lng: number | null
  geo_accuracy: 'street' | 'city' | null
  created_at: string
  updated_at: string
}

export interface LocalDeal {
  id: string
  owner_id: string
  title: string
  description: string
  city: string
  category: string
  place_name: string | null
  website_url: string | null
  address: string | null
  discount: string | null
  valid_until: string | null
  photos: string[]
  contact_name: string | null
  contact_phone: string | null
  contact_telegram: string | null
  contact_viber: string | null
  contact_instagram: string | null
  contact_email: string | null
  contact_whatsapp: string | null
  rating: number
  reviews_count: number
  is_promoted: boolean
  promoted_until: string | null
  bumped_at: string | null
  sort_at: string
  is_active: boolean
  archived_at: string | null
  views: number
  source: string | null
  source_id: string | null
  source_url: string | null
  merged_sources: MergedSource[]
  checked_at: string | null
  description_origin: string | null
  lat: number | null
  lng: number | null
  geo_accuracy: 'street' | 'city' | null
  created_at: string
  updated_at: string
  expires_at?: string | null
}

export type AnyListing = Apartment | Service | LocalDeal

export interface Ad {
  id: string
  title: string
  description: string
  image_url: string | null
  ad_type: AdType
  target_tab: TabKey | 'all'
  city: string
  link_url: string | null
  expires_at: string | null
  clicks: number
  is_active: boolean
  created_by: string | null
  created_at: string
}

export interface AiSettings {
  openrouter_api_key: string
  openrouter_model: string
  vk_service_token: string
  vk_group_token: string
  vk_group_id: string
  vk_group_posting: boolean
  vk_user_token: string
  vk_app_id: string
  vk_user_token_at: string | null
  telegram_channels: string
  updated_at: string
}

export const AI_MODELS = [
  'deepseek/deepseek-v4.1-flash',
  'deepseek/deepseek-chat',
  'deepseek/deepseek-r1',
  'google/gemini-2.5-flash',
  'openai/gpt-4o-mini',
  'qwen/qwen-2.5-72b-instruct',
] as const

export interface MasterWork {
  id: string
  service_id: string
  owner_id: string
  image_url: string
  caption: string
  sort_order: number
  created_at: string
}

export type ReportReason = 'scam' | 'wrong_data' | 'spam' | 'no_answer' | 'other'
export type ReportStatus = 'new' | 'in_progress' | 'resolved' | 'rejected'

export interface Report {
  id: string
  reporter_id: string | null
  item_type: ItemType
  item_id: string
  reason: ReportReason
  comment: string
  status: ReportStatus
  admin_note: string
  weight?: number
  reviewed_at?: string | null
  created_at: string
  updated_at: string
  reporter_name?: string | null
  item_title?: string | null
  replies?: number
  last_reply_at?: string | null
  last_reply_by_admin?: boolean
}

export type ReportAudience = 'all' | 'owner'

export interface ReportMessage {
  id: string
  report_id: string
  author_id: string | null
  by_admin: boolean
  audience: ReportAudience
  body: string
  image_path: string | null
  image_url?: string | null
  created_at: string
  author_name?: string | null
}

export type ReportRole = 'admin' | 'reporter' | 'owner'

export interface ReportCase {
  id: string
  reason: ReportReason
  status: ReportStatus
  item_type: 'apartment' | 'service' | 'deal'
  item_id: string
  item_title: string | null
  created_at: string
  role: ReportRole
  comment: string | null
  admin_note: string | null
  owner_id: string | null
}

export interface ReportTemplate {
  id: string
  title: string
  body: string
  sort: number
}

export interface ReportUserCard {
  id: string
  name: string | null
  created_at: string
  phone_verified: boolean
  blocked_at?: string | null
  blocked_reason?: string | null
}

export interface ReportSubjectStats {
  owner: ReportUserCard | null
  against: number
  confirmed: number
  rejected: number
  reporter: ReportUserCard | null
  reporter_total: number
  reporter_confirmed: number
}

export interface AppNotification {
  id: string
  user_id: string
  kind: string
  title: string
  body: string | null
  link: string | null
  report_id: string | null
  read_at: string | null
  created_at: string
  amount?: number
}

export interface Review {
  id: string
  user_id: string
  item_type: ItemType
  item_id: string
  rating: number
  comment: string | null
  author_name: string | null
  reply: string | null
  replied_at: string | null
  created_at: string
  updated_at: string
}

export interface Bookmark {
  id: string
  user_id: string
  item_type: ItemType
  item_id: string
  created_at: string
}

export type FeedEntry =
  | { kind: 'apartment'; item: Apartment }
  | { kind: 'service'; item: Service }
  | { kind: 'deal'; item: LocalDeal }

export interface FeedFilters {
  q: string
  district: string
  rent: '' | 'month' | 'day'
  deal: '' | 'sale' | 'rent_daily' | 'rent_long'
  property: '' | 'apartment' | 'house'
  rooms: number[]
  roomsMin: number
  priceMin: string
  priceMax: string
  category: string
  sort: 'new' | 'price_asc' | 'price_desc' | 'rating' | 'near'
  /** Станция метро (только Минск). */
  metro: string
  /** Максимум минут пешком до метро, 0 - любое. */
  metroWalk: number
  /** Только объявления за последние сутки. */
  freshOnly: boolean
  /** Только от собственника (жильё). */
  ownerOnly: boolean
  /** Только рядом с метро. */
  nearMetro: boolean
}

export const emptyFilters: FeedFilters = {
  q: '',
  district: '',
  rent: '',
  deal: '',
  property: '',
  rooms: [],
  roomsMin: 0,
  priceMin: '',
  priceMax: '',
  category: '',
  sort: 'new',
  metro: '',
  metroWalk: 0,
  freshOnly: false,
  ownerOnly: false,
  nearMetro: false,
}

export interface ContactSet {
  contact_name: string | null
  contact_phone: string | null
  contact_telegram: string | null
  contact_viber: string | null
  contact_instagram: string | null
  contact_email: string | null
  contact_whatsapp: string | null
}

export interface IntegrationSettings {
  id: string
  telegram_bot_token: string | null
  telegram_post_token: string | null
  telegram_channel: string | null
  telegram_posting: boolean
  google_client_secret: string | null
  yandex_client_secret: string | null
  updated_at: string
}

export interface SiteSettings {
  id: string
  brand_tagline: string | null
  site_name: string | null
  seo_title: string | null
  seo_description: string | null
  about: string | null
  phone: string | null
  email: string | null
  telegram: string | null
  telegram_channel: string | null
  vk_group?: string | null
  instagram: string | null
  address: string | null
  working_hours: string | null
  footer_note: string | null
  maintenance_on?: boolean | string
  maintenance_text?: string | null
  privacy_body: string | null
  terms_body?: string | null
  terms_updated_at?: string | null
  privacy_updated_at: string | null
  metrika_id: string | null
  telegram_bot: string | null
  turnstile_site_key: string | null
  google_client_id: string | null
  yandex_client_id: string | null
  home_limit: number
  notify_sound_enabled: boolean
  notify_popup_enabled: boolean
  updated_at: string
}
