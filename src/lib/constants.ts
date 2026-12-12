import type { TabKey } from './types'

export const ALL_CITIES = 'Вся Беларусь'

export const CITIES = [
  ALL_CITIES,
  'Минск',
  'Гродно',
  'Брест',
  'Витебск',
  'Гомель',
  'Могилёв',
  'Барановичи',
  'Бобруйск',
  'Пинск',
  'Лида',
  'Солигорск',
  'Новополоцк',
  'Орша',
  'Мозырь',
] as const

export type CityName = (typeof CITIES)[number]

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

export const PRICE_UNITS: Record<string, string> = {
  month: 'BYN/мес',
  day: 'BYN/сутки',
  hour: 'BYN/час',
  m2: 'BYN/м²',
  job: 'BYN/работа',
  visit: 'BYN/выезд',
}

export const TABS: { key: TabKey; label: string; path: string }[] = [
  { key: 'home', label: 'Квартиры', path: '/' },
  { key: 'masters', label: 'Мастера', path: '/masters' },
  { key: 'services', label: 'Услуги', path: '/services' },
  { key: 'deals', label: 'Акции', path: '/deals' },
]

export const SORT_OPTIONS: { value: 'new' | 'price_asc' | 'price_desc' | 'rating'; label: string }[] = [
  { value: 'new', label: 'Сначала новые' },
  { value: 'price_asc', label: 'Цена: по возрастанию' },
  { value: 'price_desc', label: 'Цена: по убыванию' },
  { value: 'rating', label: 'По рейтингу' },
]

const CITY_PREPOSITIONAL: Record<string, string> = {
  Минск: 'Минске',
  Гродно: 'Гродно',
  Брест: 'Бресте',
  Витебск: 'Витебске',
  Гомель: 'Гомеле',
  Могилёв: 'Могилёве',
  Барановичи: 'Барановичах',
  Бобруйск: 'Бобруйске',
  Пинск: 'Пинске',
  Лида: 'Лиде',
  Солигорск: 'Солигорске',
  Новополоцк: 'Новополоцке',
  Орша: 'Орше',
  Мозырь: 'Мозыре',
}

/** «в Минске», «в Витебске» — предложный падеж для текстов интерфейса. */
export function cityIn(city: string): string {
  if (city === ALL_CITIES) return 'Беларуси'
  return CITY_PREPOSITIONAL[city] ?? city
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
