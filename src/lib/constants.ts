import type { TabKey } from './types'
import regionsData from '../data/cities.json'
import cityInData from '../data/city-in.json'
import townsData from '../data/towns.json'

export const ALL_CITIES = 'Вся Беларусь'

const TOWN_KINDS: Record<string, string> = {}
for (const town of townsData as { name: string; kind?: string }[]) {
  if (town.kind && town.kind !== 'г.' && !TOWN_KINDS[town.name]) TOWN_KINDS[town.name] = town.kind
}

/** Подпись города для людей: деревни и агрогородки получают приставку «д.», «аг.». */
export function cityLabel(city: string): string {
  const kind = TOWN_KINDS[city]
  return kind ? `${kind} ${city}` : city
}

export interface RegionDef {
  id: string
  label: string
  short: string
  cities: string[]
}

export const REGIONS: RegionDef[] = regionsData as RegionDef[]

/** Города для быстрого выбора в шапке и подсказках. */
export const POPULAR_CITIES = [
  'Минск',
  'Гомель',
  'Гродно',
  'Брест',
  'Витебск',
  'Могилёв',
  'Бобруйск',
  'Барановичи',
  'Борисов',
  'Пинск',
  'Орша',
  'Мозырь',
]

export const CITIES: string[] = [ALL_CITIES, ...REGIONS.flatMap((region) => region.cities)]

export function regionOfCity(city: string): RegionDef | undefined {
  return REGIONS.find((region) => region.cities.includes(city))
}

export const DISTRICTS: Record<string, string[]> = {
  Минск: [
    'Центральный',
    'Советский',
    'Первомайский',
    'Партизанский',
    'Заводской',
    'Ленинский',
    'Октябрьский',
    'Московский',
    'Фрунзенский',
  ],
  Гродно: ['Ленинский', 'Октябрьский', 'Занеманский', 'Девятовка', 'Ольшанка', 'Вишневец'],
  Брест: ['Ленинский', 'Московский', 'Южный', 'Вулька', 'Гершоны', 'Ковалёво'],
  Витебск: ['Железнодорожный', 'Октябрьский', 'Первомайский', 'Билево', 'Марковщина'],
  Гомель: ['Центральный', 'Советский', 'Железнодорожный', 'Новобелицкий', 'Волотова'],
  Могилёв: ['Ленинский', 'Октябрьский', 'Заднепровье', 'Казмировская', 'Спутник'],
  Барановичи: ['Центр', 'Северный', 'Южный', 'Текстильщик'],
  Бобруйск: ['Центр', 'Киселевичи', 'Форштадт', 'Еловики'],
  Пинск: ['Центр', 'Луги', 'Заширье', 'Колос'],
  Лида: ['Центр', 'Северный', 'Южный', 'Молодёжный'],
  Солигорск: ['Центр', 'Строителей', 'Калийщиков'],
  Новополоцк: ['Центр', 'Молодёжный', 'Нефтяников'],
  Орша: ['Центр', 'Льнокомбинат', 'Заречье'],
  Мозырь: ['Центр', 'Молодёжный', 'Заречье', 'Пески'],
  Борисов: ['Центр', 'Печи', 'Лядище', 'Замушье'],
  Жодино: ['Центр', 'Северный', 'Южный', 'Заречье'],
  Молодечно: ['Центр', 'Городок', 'Замковая', 'Южный'],
  Слуцк: ['Центр', 'Северный', 'Южный', 'Голубы'],
  Полоцк: ['Центр', 'Задвинье', 'Ксты', 'Экиман'],
  Речица: ['Центр', 'Заречье', 'Нефтяников'],
  Жлобин: ['Центр', 'Северный', 'Южный', 'Барский'],
  Светлогорск: ['Центр', 'Молодёжный', 'Энергетиков'],
}

export interface CategoryDef {
  value: string
  label: string
  emoji: string
}

export const REPAIR_CATEGORIES: CategoryDef[] = [
  { value: 'remont', label: 'Ремонт квартир', emoji: '🛠️' },
  { value: 'santehnika', label: 'Сантехника', emoji: '🚿' },
  { value: 'elektrika', label: 'Электрика', emoji: '💡' },
  { value: 'stroyka', label: 'Стройка и отделка', emoji: '🧱' },
  { value: 'mebel', label: 'Мебель на заказ', emoji: '🪑' },
  { value: 'plitka', label: 'Плитка и укладка', emoji: '🧩' },
  { value: 'okna', label: 'Окна и двери', emoji: '🚪' },
  { value: 'kondicionery', label: 'Кондиционеры', emoji: '❄️' },
]

export const OTHER_CATEGORIES: CategoryDef[] = [
  { value: 'auto', label: 'Авто и сервис', emoji: '🚗' },
  { value: 'beauty', label: 'Красота и бьюти', emoji: '💅' },
  { value: 'cargo', label: 'Грузоперевозки', emoji: '🚚' },
  { value: 'tutors', label: 'Репетиторы', emoji: '📚' },
  { value: 'cleaning', label: 'Уборка', emoji: '🧽' },
  { value: 'pets', label: 'Питомцы', emoji: '🐾' },
  { value: 'events', label: 'Праздники и фото', emoji: '📸' },
  { value: 'other', label: 'Другое', emoji: '✨' },
]

export const DEAL_CATEGORIES: CategoryDef[] = [
  { value: 'food', label: 'Еда и кофе', emoji: '☕' },
  { value: 'beauty', label: 'Красота', emoji: '💅' },
  { value: 'fitness', label: 'Спорт', emoji: '🏋️' },
  { value: 'shops', label: 'Магазины', emoji: '🛍️' },
  { value: 'kids', label: 'Детям', emoji: '🧸' },
  { value: 'services', label: 'Услуги', emoji: '🔧' },
]

export const TABS: { key: TabKey; label: string; path: string }[] = [
  { key: 'home', label: 'Квартиры', path: '/apartments' },
  { key: 'masters', label: 'Мастера', path: '/masters' },
  { key: 'services', label: 'Услуги', path: '/services' },
  { key: 'deals', label: 'Акции', path: '/deals' },
]

export const SORT_OPTIONS: { value: 'new' | 'price_asc' | 'price_desc' | 'rating' | 'near'; label: string }[] = [
  { value: 'new', label: 'Сначала новые' },
  { value: 'near', label: 'Сначала ближайшие' },
  { value: 'price_asc', label: 'Цена: по возрастанию' },
  { value: 'price_desc', label: 'Цена: по убыванию' },
  { value: 'rating', label: 'По рейтингу' },
]

const CITY_IN_OVERRIDES: Record<string, string> = cityInData

/** «в Минске», «в Витебске» - предложный падеж для текстов интерфейса. */
export function cityIn(city: string): string {
  if (city === ALL_CITIES) return 'Беларуси'
  const override = CITY_IN_OVERRIDES[city]
  if (override) return override
  if (/[иы]$/.test(city)) return `${city.slice(0, -1)}ах`
  if (/[ая]$/.test(city)) return `${city.slice(0, -1)}е`
  if (/[оеэую]$/.test(city)) return city
  if (/[е]$/.test(city)) return city
  if (/й$/.test(city)) return `${city.slice(0, -1)}м`
  if (/ь$/.test(city)) return `${city.slice(0, -1)}е`
  return `${city}е`
}

/** Человеческие названия площадок-источников для блока «есть также на…». */
export const SOURCE_LABELS: Record<string, string> = {
  onliner: 'Onliner',
  realt: 'Realt.by',
  gohome: 'GoHome.by',
  domovita: 'Domovita',
  anika: 'Anika.by',
  fifteen: '15.by',
  vne: 'Vne.by',
  telegram: 'Telegram',
  vk: 'ВКонтакте',
  kufar: 'Kufar',
}

export function sourceLabel(source: string | null | undefined): string {
  if (!source) return 'внешний сайт'
  return SOURCE_LABELS[source] ?? source
}

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
}

function transliterate(value: string): string {
  return value
    .toLowerCase()
    .split('')
    .map((char) => TRANSLIT[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const slugToCity = new Map<string, string>()
const cityToSlug = new Map<string, string>()

for (const city of CITIES) {
  if (city === ALL_CITIES) continue
  const base = transliterate(city) || 'gorod'
  let slug = base
  let counter = 2
  while (slugToCity.has(slug)) slug = `${base}-${counter++}`
  slugToCity.set(slug, city)
  cityToSlug.set(city, slug)
}

/** Адрес городской страницы: «Гродно» → grodno. */
export function citySlug(city: string): string | null {
  return cityToSlug.get(city) ?? null
}

/** Город по адресу страницы; null, если такого города нет. */
export function cityFromSlug(slug: string | undefined): string | null {
  if (!slug) return null
  return slugToCity.get(slug.toLowerCase()) ?? null
}

export function categoriesForTab(tab: TabKey): CategoryDef[] {
  if (tab === 'masters') return REPAIR_CATEGORIES
  if (tab === 'services') return OTHER_CATEGORIES
  if (tab === 'deals') return DEAL_CATEGORIES
  return []
}

export function categoryLabel(tab: TabKey, value: string): string {
  return categoriesForTab(tab).find((c) => c.value === value)?.label ?? value
}
