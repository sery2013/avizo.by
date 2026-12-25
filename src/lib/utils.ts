import type { FeedEntry, AnyListing } from './types'

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(Math.round(value))
}

export function formatPrice(value: number | null | undefined, unit?: string): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'Цена по договорённости'
  const base = `${formatNumber(Number(value))} BYN`
  return unit ? `${base}${unit.startsWith('/') ? unit : `/${unit}`}` : base
}

const PRICE_UNIT_LABELS: Record<string, string> = {
  month: 'мес',
  day: 'сутки',
  hour: 'час',
  m2: 'м²',
  job: 'работа',
  visit: 'выезд',
  total: '',
}

export function unitLabel(unit: string | null | undefined): string | undefined {
  if (!unit) return undefined
  return PRICE_UNIT_LABELS[unit] ?? unit
}

/** Сколько символов оставляем до названия города: дальше поиск всё равно обрезает. */
const MAX_SEO_NAME = 100

/** Приметы объявления, которые разводят соседние страницы в выдаче. */
function listingFacts(item: AnyListing): string[] {
  const address = item.address?.replace(/\s+/g, ' ').trim()
  const facts: string[] = []
  // У части объявлений адреса нет, зато есть площадь: она тоже разводит заголовки.
  if (address && !item.title.toLowerCase().includes(address.toLowerCase())) facts.push(address)
  else if ('area' in item && item.area) facts.push(`${Math.round(item.area)} м²`)
  const price =
    'price' in item && item.price != null
      ? formatPrice(item.price, unitLabel(item.price_unit))
      : 'price_from' in item && item.price_from != null
        ? `от ${formatPrice(item.price_from, unitLabel(item.price_unit))}`
        : ''
  if (price && price !== 'Цена по договорённости') facts.push(price)
  return facts
}

/** Заголовок страницы объявления: адрес и цена делают его уникальным в выдаче. */
export function listingSeoTitle(item: AnyListing, siteName: string, archived = false): string {
  const details = listingFacts(item)
  const joined = details.length ? `${item.title}, ${details.join(', ')}` : item.title
  // Длинный хвост обрезаем: в выдаче он всё равно не виден, а дубли убирает начало.
  const name = joined.length > MAX_SEO_NAME ? `${joined.slice(0, MAX_SEO_NAME - 1).trimEnd()}…` : joined
  const city = item.city && !name.toLowerCase().includes(item.city.toLowerCase()) ? ` - ${item.city}` : ''
  return `${archived ? 'Снято с публикации: ' : ''}${name}${city} | ${siteName}`
}

/** Описание тоже должно отличаться, иначе поиск склеивает страницы одного города. */
export function listingSeoDescription(item: AnyListing, siteName: string): string {
  const base = item.description.replace(/\s+/g, ' ').trim() || `${item.city}: ${item.title}. Фото и контакты на ${siteName}.`
  const facts = listingFacts(item)
    .filter((fact) => (/byn/i.test(fact) ? !/byn/i.test(base) : !base.toLowerCase().includes(fact.toLowerCase())))
    .join(', ')
  const text = facts ? `${base.replace(/[.\s]+$/, '')}. ${facts}.` : base
  return text.slice(0, 300)
}

export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few
  return many
}

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const MONTHS_GEN = [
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

export function timeAgo(iso: string): string {
  const date = new Date(iso)
  const diff = Date.now() - date.getTime()
  if (Number.isNaN(diff)) return ''
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'только что'
  if (minutes < 60) return `${minutes} ${plural(minutes, 'минуту', 'минуты', 'минут')} назад`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} ${plural(hours, 'час', 'часа', 'часов')} назад`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'вчера'
  if (days < 7) return `${days} ${plural(days, 'день', 'дня', 'дней')} назад`
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`
}

/** Подсказка к бейджу актуальности: когда парсер последний раз открывал источник. */
export function freshnessHint(iso: string | null | undefined): string {
  return iso ? `Источник открывался ${timeAgo(iso)}` : ''
}

/** Объявление проверено на площадке-источнике в последние двое суток. */
export function checkedRecently(iso: string | null | undefined): boolean {
  if (!iso) return false
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return false
  return Date.now() - time < 48 * 60 * 60 * 1000
}

export function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getDate()} ${MONTHS_GEN[date.getMonth()]} ${date.getFullYear()}`
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`
}

export function isPromoted(item: Pick<AnyListing, 'is_promoted' | 'promoted_until'> | null | undefined): boolean {
  if (!item || !item.is_promoted) return false
  if (!item.promoted_until) return true
  return new Date(item.promoted_until).getTime() > Date.now()
}

export function isAdActive(ad: { is_active: boolean; expires_at: string | null }): boolean {
  if (!ad.is_active) return false
  if (!ad.expires_at) return true
  return new Date(ad.expires_at).getTime() > Date.now()
}

export function priceOf(entry: FeedEntry): number | null {
  if (entry.kind === 'apartment') return Number(entry.item.price)
  if (entry.kind === 'service') return entry.item.price_from === null ? null : Number(entry.item.price_from)
  return null
}

/** Суточная аренда приводится к месячной, иначе сортировка по цене путает единицы. */
export function sortPriceOf(entry: FeedEntry): number | null {
  const price = priceOf(entry)
  if (price === null) return null
  if (entry.kind === 'apartment' && entry.item.price_unit === 'day') return price * 30
  return price
}

export function ratingOf(entry: FeedEntry): number {
  if (entry.kind === 'apartment') return 0
  return Number(entry.item.rating) || 0
}

export function normalizePhone(raw: string | null | undefined): string {
  if (!raw) return ''
  const digits = raw.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) return digits
  if (digits.startsWith('80') && digits.length === 11) return `+375${digits.slice(2)}`
  if (digits.startsWith('375')) return `+${digits}`
  if (digits.length === 9) return `+375${digits}`
  return digits
}

export function formatPhone(raw: string | null | undefined): string {
  const value = normalizePhone(raw)
  const match = /^\+375(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(value)
  return match ? `+375 (${match[1]}) ${match[2]}-${match[3]}-${match[4]}` : value
}

export function telHref(phone: string | null | undefined): string | null {
  const value = normalizePhone(phone)
  return value ? `tel:${value}` : null
}

export function telegramHref(handle: string | null | undefined): string | null {
  if (!handle) return null
  const clean = handle.trim().replace(/^@/, '').replace(/^https?:\/\/t\.me\//i, '')
  return clean ? `https://t.me/${clean}` : null
}

export function viberHref(phone: string | null | undefined): string | null {
  const value = normalizePhone(phone)
  return value ? `viber://chat?number=${encodeURIComponent(value)}` : null
}

/** Прячет последние цифры номера: +375 29 564-••-•• */
export function maskPhone(raw: string | null | undefined): string {
  const value = formatPhone(raw)
  if (!value) return ''
  return value.replace(/\d{2}-\d{2}$/, '••-••')
}

export function emailHref(email: string | null | undefined): string | null {
  const value = email?.trim() || ''
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? `mailto:${value}` : null
}

export function whatsappHref(phone: string | null | undefined): string | null {
  const digits = normalizePhone(phone).replace(/\D/g, '')
  return digits.length >= 10 ? `https://wa.me/${digits}` : null
}

export function instagramHref(handle: string | null | undefined): string | null {
  if (!handle) return null
  const clean = handle.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/$/, '')
  return clean ? `https://instagram.com/${clean}` : null
}

export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  const value = raw.trim()
  if (!value) return null
  if (/^(https?:|mailto:|tel:)/i.test(value)) return value
  return `https://${value}`
}

/**
 * Сжимает фото перед загрузкой в Supabase Storage: максимальная сторона 1600px, JPEG q0.82.
 * Экономит трафик пользователя и место в бакете.
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Можно загружать только изображения')
  if (file.type === 'image/svg+xml') return file

  const objectUrl = URL.createObjectURL(file)
  try {
    const image = await loadImage(objectUrl)
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, 0, 0, width, height)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    return blob ?? file
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Не удалось прочитать изображение'))
    image.src = src
  })
}

export function initials(name: string | null | undefined, email?: string | null): string {
  const source = (name || email || '?').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return source.slice(0, 2).toUpperCase()
}


/**
 * Логотипы площадок попадают в список фото при парсинге (Onliner отдаёт свою
 * картинку 32×32 первым элементом). Такие кадры не показываем.
 */
export function isJunkPhoto(url?: string | null): boolean {
  if (!url) return false
  return /\/w:32\/h:32\//.test(url) || /directus\.onliner\.by\/assets\//.test(url)
}

export function realPhotos(photos?: string[] | null): string[] {
  return (photos ?? []).filter((url) => !isJunkPhoto(url))
}
