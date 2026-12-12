import type { TabKey } from './types'

export const ALL_CITIES = 'Вся Беларусь'

export interface RegionDef {
  id: string
  label: string
  short: string
  cities: string[]
}

export const REGIONS: RegionDef[] = [
  {
    id: 'minsk-city',
    label: 'г. Минск',
    short: 'Минск',
    cities: ['Минск'],
  },
  {
    id: 'brest',
    label: 'Брестская область',
    short: 'Брестская',
    cities: [
      'Брест',
      'Барановичи',
      'Пинск',
      'Кобрин',
      'Берёза',
      'Лунинец',
      'Ивацевичи',
      'Столин',
      'Жабинка',
      'Пружаны',
      'Дрогичин',
      'Ганцевичи',
      'Малорита',
      'Каменец',
      'Ляховичи',
      'Иваново',
      'Микашевичи',
      'Белоозёрск',
      'Давид-Городок',
      'Высокое',
      'Коссово',
      'Телеханы',
      'Антополь',
    ],
  },
  {
    id: 'vitebsk',
    label: 'Витебская область',
    short: 'Витебская',
    cities: [
      'Витебск',
      'Орша',
      'Новополоцк',
      'Полоцк',
      'Поставы',
      'Глубокое',
      'Лепель',
      'Новолукомль',
      'Городок',
      'Барань',
      'Толочин',
      'Браслав',
      'Миоры',
      'Сенно',
      'Чашники',
      'Докшицы',
      'Дубровно',
      'Верхнедвинск',
      'Шарковщина',
      'Ушачи',
      'Лиозно',
      'Россоны',
      'Бешенковичи',
    ],
  },
  {
    id: 'gomel',
    label: 'Гомельская область',
    short: 'Гомельская',
    cities: [
      'Гомель',
      'Мозырь',
      'Жлобин',
      'Светлогорск',
      'Речица',
      'Калинковичи',
      'Рогачёв',
      'Добруш',
      'Житковичи',
      'Хойники',
      'Петриков',
      'Ельск',
      'Буда-Кошелёво',
      'Ветка',
      'Чечерск',
      'Корма',
      'Наровля',
      'Октябрьский',
      'Лоев',
      'Туров',
      'Василевичи',
      'Брагин',
      'Лельчицы',
    ],
  },
  {
    id: 'grodno',
    label: 'Гродненская область',
    short: 'Гродненская',
    cities: [
      'Гродно',
      'Лида',
      'Слоним',
      'Волковыск',
      'Сморгонь',
      'Новогрудок',
      'Ошмяны',
      'Мосты',
      'Щучин',
      'Дятлово',
      'Вороново',
      'Ивье',
      'Кореличи',
      'Свислочь',
      'Берёзовка',
      'Скидель',
      'Островец',
      'Зельва',
      'Красносельский',
      'Мир',
    ],
  },
  {
    id: 'minsk',
    label: 'Минская область',
    short: 'Минская',
    cities: [
      'Борисов',
      'Солигорск',
      'Жодино',
      'Молодечно',
      'Слуцк',
      'Дзержинск',
      'Вилейка',
      'Смолевичи',
      'Несвиж',
      'Марьина Горка',
      'Столбцы',
      'Логойск',
      'Березино',
      'Любань',
      'Клецк',
      'Крупки',
      'Мядель',
      'Узда',
      'Червень',
      'Воложин',
      'Копыль',
      'Старые Дороги',
      'Фаниполь',
      'Заславль',
      'Плещеницы',
      'Смиловичи',
    ],
  },
  {
    id: 'mogilev',
    label: 'Могилёвская область',
    short: 'Могилёвская',
    cities: [
      'Могилёв',
      'Бобруйск',
      'Осиповичи',
      'Горки',
      'Кричев',
      'Быхов',
      'Шклов',
      'Климовичи',
      'Костюковичи',
      'Чаусы',
      'Славгород',
      'Кировск',
      'Мстиславль',
      'Круглое',
      'Белыничи',
      'Глуск',
      'Дрибин',
      'Хотимск',
      'Краснополье',
      'Чериков',
      'Кличев',
    ],
  },
]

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

export const PRICE_UNITS: Record<string, string> = {
  month: 'BYN/мес',
  day: 'BYN/сутки',
  hour: 'BYN/час',
  m2: 'BYN/м²',
  job: 'BYN/работа',
  visit: 'BYN/выезд',
}

export const TABS: { key: TabKey; label: string; path: string }[] = [
  { key: 'home', label: 'Квартиры', path: '/apartments' },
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

const CITY_IN_OVERRIDES: Record<string, string> = {
  Любань: 'Любани',
  Свислочь: 'Свислочи',
  Барань: 'Барани',
  'Старые Дороги': 'Старых Дорогах',
  'Марьина Горка': 'Марьиной Горке',
  'Буда-Кошелёво': 'Буде-Кошелёво',
  'Давид-Городок': 'Давид-Городке',
}

/** «в Минске», «в Витебске» — предложный падеж для текстов интерфейса. */
export function cityIn(city: string): string {
  if (city === ALL_CITIES) return 'Беларуси'
  const override = CITY_IN_OVERRIDES[city]
  if (override) return override
  if (/[иы]$/.test(city)) return `${city.slice(0, -1)}ах`
  if (/[ая]$/.test(city)) return `${city.slice(0, -1)}е`
  if (/[оеэую]$/.test(city)) return city
  if (/й$/.test(city)) return `${city.slice(0, -1)}м`
  if (/ь$/.test(city)) return `${city.slice(0, -1)}е`
  return `${city}е`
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
