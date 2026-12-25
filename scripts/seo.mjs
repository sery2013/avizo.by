const SITE_URL = 'https://avizo.by'.replace(/\/+$/, '')

// Сколько дней снятое объявление остаётся в поиске. Дальше страница живёт, но с noindex.
// Страница снятого объявления полезна только как заглушка с ссылками на живые
// подборки: тонкий текст без цены и контактов в индексе работать не может.
const ARCHIVED_INDEX_DAYS = 0

const KINDS = [
  { table: 'apartments', path: 'apartment', label: 'Квартира', priceColumn: 'price' },
  { table: 'services', path: 'service', label: 'Услуга', priceColumn: 'price_from' },
  { table: 'local_deals', path: 'deal', label: 'Акция', priceColumn: null },
]

const TABS = [
  { path: '' },
  { path: '/apartments' },
  { path: '/sale' },
  { path: '/daily' },
  { path: '/long-term' },
  { path: '/houses' },
  { path: '/houses/sale' },
  { path: '/houses/long-term' },
  { path: '/houses/daily' },
  { path: '/masters' },
  { path: '/services' },
  { path: '/services/vacancies' },
  { path: '/deals' },
  { path: '/privacy' },
  { path: '/terms' },
]

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
}

// Страницы /privacy и /terms меняются только вместе с текстом правил.
const STATIC_LAST_MODIFIED = '2026-12-01'

const WATERMARK_HOSTS = ['posutki.by', 'anika.by', 'domovita.by']

/** Превью ссылки: jpg 1200px, а для сайтов с логотипом в кадре - без нижней полосы. */
const JUNK_PHOTO = /\/w:32\/h:32\/|directus\.onliner\.by\/assets/

function firstPhoto(item) {
  if (!Array.isArray(item.photos)) return null
  return item.photos.find((url) => typeof url === 'string' && !JUNK_PHOTO.test(url)) ?? null
}

function socialImageUrl(url) {
  if (!/^https?:\/\//i.test(url)) return url
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
  const watermark = WATERMARK_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))
  const params = new URLSearchParams({ url, output: 'jpg', q: '82', w: '1200' })
  if (watermark) {
    params.set('cx', '0')
    params.set('cy', '0')
    params.set('cw', '100%')
    params.set('ch', '85%')
  }
  return `https://wsrv.nl/?${params.toString()}`
}

function transliterate(value) {
  return value
    .toLowerCase()
    .split('')
    .map((char) => TRANSLIT[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Слова из заголовка для адреса объявления: тот же алгоритм, что slugifyTitle() в src/lib/slug.ts. */
function slugifyTitle(title, maxLength = 64) {
  const words = transliterate(title ?? '')
    .split('-')
    .filter(Boolean)
  const kept = []
  let length = 0
  for (const word of words) {
    const next = length ? length + 1 + word.length : word.length
    if (next > maxLength) break
    kept.push(word)
    length = next
  }
  return kept.join('-')
}

/** Адрес объявления: номер обязателен, слова из заголовка нужны только для читаемости. */
function listingPath(kindPath, item) {
  const slug = slugifyTitle(item.title)
  return `/listing/${kindPath}/${item.id}${slug ? `/${slug}` : ''}/`
}

const byn = (value) => `${Math.round(Number(value)).toLocaleString('ru-RU')} BYN`

const UNIT_LABELS = { month: 'мес', day: 'сутки', hour: 'час', m2: 'м²', job: 'работа', visit: 'выезд', total: '' }

/** Приметы объявления, которые разводят соседние страницы: те же, что в src/lib/utils.ts. */
function listingFacts(item) {
  const address = (item.address || '').replace(/\s+/g, ' ').trim()
  const facts = []
  if (address && !item.title.toLowerCase().includes(address.toLowerCase())) facts.push(address)
  else if (item.area) facts.push(`${Math.round(item.area)} м²`)
  const value = item.price ?? item.price_from
  if (value != null) {
    const unit = UNIT_LABELS[item.price_unit] ?? item.price_unit
    const prefix = item.price == null && item.price_from != null ? 'от ' : ''
    facts.push(`${prefix}${byn(value)}${unit ? `/${unit}` : ''}`)
  }
  return facts
}

/**
 * Похожие объявления берём не подряд, а с шагом по всему городу: иначе ссылки
 * замыкаются на первые двадцать карточек, а остальные страницы остаются без входящих.
 */
function relatedInBucket(bucket, item, limit = 8) {
  const n = bucket.length
  if (n <= 1) return []
  const index = bucket.findIndex((row) => row.id === item.id)
  if (index < 0) return []
  const gcd = (a, b) => (b ? gcd(b, a % b) : a)
  let step = Math.max(1, Math.floor(n / limit))
  while (gcd(step, n) !== 1) step += 1
  const picked = []
  const seen = new Set([index])
  for (let k = 1; picked.length < limit && k < n; k += 1) {
    const at = (index + k * step) % n
    if (seen.has(at)) continue
    seen.add(at)
    picked.push(bucket[at])
  }
  return picked
}

/** Тот же заголовок, что listingSeoTitle() в src/lib/utils.ts: адрес и цена убирают дубли. */
function listingSeoTitle(item, siteName, archived = false) {
  const details = listingFacts(item)
  const joined = details.length ? `${item.title}, ${details.join(', ')}` : item.title
  const name = joined.length > 100 ? `${joined.slice(0, 99).trimEnd()}…` : joined
  const city = item.city && !name.toLowerCase().includes(item.city.toLowerCase()) ? ` - ${item.city}` : ''
  return `${archived ? 'Снято с публикации: ' : ''}${name}${city} | ${siteName}`
}

/** Описание тоже должно отличаться, иначе поиск склеивает страницы одного города. */
function listingSeoDescription(item, siteName, label) {
  const base = (item.description || '').replace(/\s+/g, ' ').trim() || `${label} в ${item.city}: ${item.title}. Контакты и фото на ${siteName}.`
  const facts = listingFacts(item)
    .filter((fact) => (/byn/i.test(fact) ? !/byn/i.test(base) : !base.toLowerCase().includes(fact.toLowerCase())))
    .join(', ')
  return (facts ? `${base.replace(/[.\s]+$/, '')}. ${facts}.` : base).slice(0, 300)
}

/** Цена и основные параметры: робот без JavaScript должен видеть их в тексте страницы. */
function listingLead(kind, item) {
  const specs = []
  let price = ''
  if (kind.path === 'apartment') {
    if (item.price) price = byn(item.price) + (item.price_unit === 'm2' ? ' за м²' : '')
    if (item.rooms) specs.push(item.rooms === 0 ? 'Студия' : `${item.rooms} комн.`)
    if (item.area) specs.push(`${Math.round(item.area)} м²`)
    if (item.floor) specs.push(`${item.floor} из ${item.total_floors ?? '?'} этажей`)
  } else if (kind.path === 'service') {
    if (item.price_from) price = `от ${byn(item.price_from)}`
    specs.push(item.section === 'repair' ? 'Мастер' : 'Услуга')
    if (item.experience_years) specs.push(`опыт ${item.experience_years} лет`)
  } else {
    if (item.discount) price = item.discount
    if (item.place_name) specs.push(item.place_name)
    if (item.valid_until) specs.push(`до ${new Date(item.valid_until).toLocaleDateString('ru-RU')}`)
  }
  if (item.city) specs.push(item.city)
  const specsHtml = specs.length
    ? `<ul class="pr-specs">${specs.map((value) => `<li>${escapeHtml(value)}</li>`).join('')}</ul>`
    : ''
  return `${price ? `<p class="pr-lead-price">${escapeHtml(price)}</p>` : ''}${specsHtml}`
}

/** Предложный падеж: тот же алгоритм, что cityIn() в src/lib/constants.ts. */
function cityIn(city, overrides) {
  const override = overrides[city]
  if (override) return override
  if (/[иы]$/.test(city)) return `${city.slice(0, -1)}ах`
  if (/[ая]$/.test(city)) return `${city.slice(0, -1)}е`
  if (/[оеэую]$/.test(city)) return city
  if (/[е]$/.test(city)) return city
  if (/й$/.test(city)) return `${city.slice(0, -1)}м`
  if (/ь$/.test(city)) return `${city.slice(0, -1)}е`
  return `${city}е`
}

async function loadCityIn() {
  const { readFile } = await import('node:fs/promises')
  return JSON.parse(await readFile('src/data/city-in.json', 'utf8'))
}

async function loadRegions() {
  const { readFile } = await import('node:fs/promises')
  return JSON.parse(await readFile('src/data/cities.json', 'utf8'))
}

/** Тот же slug, что и в src/lib/constants.ts (citySlug). */
async function loadCitySlugs() {
  const { readFile } = await import('node:fs/promises')
  const regions = JSON.parse(await readFile('src/data/cities.json', 'utf8'))
  const slugs = new Map()
  const used = new Set()
  for (const region of regions) {
    for (const city of region.cities) {
      const base = transliterate(city) || 'gorod'
      let slug = base
      let counter = 2
      while (used.has(slug)) slug = `${base}-${counter++}`
      used.add(slug)
      slugs.set(city, slug)
    }
  }
  return slugs
}

async function loadLocalEnv() {
  if (process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY) return
  try {
    const { readFile } = await import('node:fs/promises')
    const raw = await readFile('.env.local', 'utf8')
    for (const line of raw.split('\n')) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim()
    }
  } catch {
    // no local env file - CI passes values directly
  }
}

await loadLocalEnv()

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY

const FALLBACK_META = {
  name: 'Avizo BY',
  title: 'Avizo BY - квартиры, мастера, услуги и акции в городах Беларуси',
  description:
    'Квартиры от собственников, проверенные мастера по ремонту, бытовые услуги и скидки магазинов в Минске, Гомеле, Гродно, Бресте и других городах Беларуси. Публикация объявлений бесплатна.',
}

/** Название сайта и мета главной задаются в админке (site_settings). */
async function fetchSiteMeta() {
  if (!SUPABASE_URL || !SUPABASE_KEY) return FALLBACK_META
  try {
    const url = `${SUPABASE_URL}/rest/v1/site_settings?select=site_name,seo_title,seo_description&id=eq.main&limit=1`
    const response = await fetch(url, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    })
    if (!response.ok) return FALLBACK_META
    const [row] = await response.json()
    return {
      name: row?.site_name?.trim() || FALLBACK_META.name,
      title: row?.seo_title?.trim() || FALLBACK_META.title,
      description: row?.seo_description?.trim() || FALLBACK_META.description,
    }
  } catch {
    return FALLBACK_META
  }
}

export const SITE_META = await fetchSiteMeta()
const SITE_NAME = SITE_META.name

const ARCHIVED_KIND = { apartments: 'apartment', services: 'service', local_deals: 'deal' }

/** Снятые объявления закрыты для прямого чтения: берем их функцией без контактов. */
async function fetchArchivedListings(table, limit) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_archived_listings`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_kind: ARCHIVED_KIND[table], p_limit: limit }),
  })
  if (!response.ok) {
    console.warn(`seo: archived ${table} -> ${response.status}`)
    return []
  }
  return response.json()
}

async function fetchListings(table, priceColumn, options = {}) {
  const { archived = false, limit = 5000 } = options
  if (!SUPABASE_URL || !SUPABASE_KEY) return []
  if (archived) return fetchArchivedListings(table, limit)
  const columns = ['id', 'title', 'description', 'city', 'photos', 'created_at', 'content_changed_at', 'is_active']
  if (priceColumn) columns.push(priceColumn)
  if (table === 'services') columns.push('section', 'category', 'is_job')
  if (table === 'apartments') columns.push('rooms', 'deal_type', 'property_type', 'price_unit', 'area', 'floor', 'total_floors', 'district')
  if (table === 'services') columns.push('experience_years', 'price_unit')
  if (table === 'local_deals') columns.push('discount', 'place_name', 'valid_until')
  if (!columns.includes('address')) columns.push('address')
  if (table !== 'apartments') columns.push('rating', 'reviews_count')
  const withContact =
    table === 'local_deals'
      ? ''
      : `&or=${encodeURIComponent(
          '(contact_phone.not.is.null,contact_telegram.not.is.null,contact_viber.not.is.null,contact_instagram.not.is.null,contact_email.not.is.null,contact_whatsapp.not.is.null)',
        )}`
  const todayIso = new Date().toISOString().slice(0, 10)
  const liveDeal = table === 'local_deals' ? `&or=${encodeURIComponent(`(valid_until.is.null,valid_until.gte.${todayIso})`)}` : ''
  // Вторичная сортировка по id нужна для стабильных страниц при постраничном чтении.
  const filter = archived
    ? 'is_active=eq.false&archived_at=not.is.null&order=archived_at.desc,id.asc'
    : `is_active=eq.true&order=created_at.desc,id.asc${liveDeal}`
  const base = `${SUPABASE_URL}/rest/v1/${table}?select=${columns.join(',')}&${filter}${archived ? '' : withContact}`
  // PostgREST отдаёт не больше 1000 строк за запрос, поэтому каталог читаем страницами.
  const pageSize = 1000
  const rows = []
  for (let offset = 0; offset < limit; offset += pageSize) {
    const take = Math.min(pageSize, limit - offset)
    const response = await fetch(`${base}&limit=${take}&offset=${offset}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    })
    if (!response.ok) {
      console.warn(`seo: ${table} -> ${response.status}`)
      break
    }
    const chunk = await response.json()
    rows.push(...chunk)
    if (chunk.length < take) break
  }
  return rows
}

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Главная страница: заголовок, описание и og-теги из админки. */
export async function applyHomeMeta(readFile, writeFile) {
  const html = await readFile('dist/index.html', 'utf8')
  const patched = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(SITE_META.title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${escapeHtml(SITE_META.description)}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${escapeHtml(SITE_META.title)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${escapeHtml(SITE_META.description)}" />`,
    )
    .replace(
      /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:site_name" content="${escapeHtml(SITE_META.name)}" />`,
    )
    .replace(/"@type": "WebSite",\s*"name": "[^"]*"/, `"@type": "WebSite", "name": ${JSON.stringify(SITE_META.name)}`)
  await writeFile('dist/index.html', patched)
  return SITE_META.name
}

/** Главная: готовый заголовок, разделы, свежие объявления и города для поиска. */
export async function prerenderHome(readFile, writeFile) {
  const shell = await readFile('dist/index.html', 'utf8')
  const [apartments, services, deals] = await Promise.all([
    fetchListings('apartments', 'price'),
    fetchListings('services', 'price_from'),
    fetchListings('local_deals', null),
  ])
  const masters = services.filter((item) => item.section === 'repair')
  const servicesOnly = services.filter((item) => item.section !== 'repair')
  const total = apartments.length + services.length + deals.length

  const slugs = await loadCitySlugs()
  const stats = await fetchCityStats()
  const regions = await loadRegions()
  const cities = regions
    .flatMap((region) => region.cities)
    .map((city) => ({ city, slug: slugs.get(city), total: stats.get(city) ? cityTotalOf(stats.get(city)) : 0 }))
    .filter((row) => row.slug && row.total >= CITY_MIN_LISTINGS)
    .sort((a, b) => b.total - a.total)
    .slice(0, 16)

  const sectionLinks = `<h2 class="pr-h2">Разделы</h2><ul class="pr-links">${SECTIONS.map(
    (section) =>
      `<li><a href="${SITE_URL}/${section.dir}">${escapeHtml(section.heading.replace(' в Беларуси', ''))}</a></li>`,
  ).join('')}<li><a href="${SITE_URL}/cities/">Все города</a></li></ul>`

  const cityLinks = cities.length
    ? `<h2 class="pr-h2">Города Беларуси</h2><ul class="pr-links">${cities
        .map(
          (row) =>
            `<li><a href="${SITE_URL}/city/${row.slug}/">${escapeHtml(row.city)} <span>${row.total}</span></a></li>`,
        )
        .join('')}</ul>`
    : ''

  const body = staticBody({
    heading: 'Квартиры, мастера и услуги в Беларуси',
    intro: `Avizo BY - бесплатные объявления Беларуси: ${total} актуальных предложений. Квартиры от собственников, проверенные мастера, бытовые услуги и скидки магазинов в Минске, Гомеле, Гродно, Бресте и других городах.`,
    groups: [
      { title: 'Квартиры', kindPath: 'apartment', items: apartments },
      { title: 'Мастера и услуги', kindPath: 'service', items: [...masters, ...servicesOnly] },
      { title: 'Скидки и акции', kindPath: 'deal', items: deals },
    ],
    faq: [
      ['Как разместить объявление?', 'Нажмите «Подать объявление», заполните описание и добавьте фото. Публикация бесплатная.'],
      ['Нужна ли регистрация?', 'Для подачи объявления нужен вход по номеру телефона или через Яндекс, иначе объявление некуда привязать.'],
      ['Берёте ли вы комиссию?', 'Нет, звонки и переписка с продавцом бесплатны, комиссию за просмотр мы не берём.'],
    ],
    extra: `${sectionLinks}${cityLinks}`,
  })

  const html = shell.replace('<div id="root"></div>', `<div id="root">${body}</div>`)
  const json = breadcrumbJsonLd([{ name: 'Главная', path: '/' }])
  await writeFile('dist/index.html', withStaticCss(setCanonical(html, SITE_URL, `<script type="application/ld+json">${json}</script>`)))
  return total
}

/** Город попадает в поиск, только если в нём есть живое содержимое. */
const CITY_MIN_LISTINGS = 5

function pluralRu(count, one, few, many) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

/** Счётчики по городам из базы: те же числа, что видит посетитель. */
async function fetchCityStats() {
  if (!SUPABASE_URL || !SUPABASE_KEY) return new Map()
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/city_stats`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!response.ok) {
      console.warn(`seo: city_stats -> ${response.status}`)
      return new Map()
    }
    const rows = await response.json()
    return new Map(rows.map((row) => [row.city, row]))
  } catch (error) {
    console.warn(`seo: city_stats ${error.message}`)
    return new Map()
  }
}

const num = (value) => Number(value ?? 0)
const cityTotalOf = (stats) =>
  num(stats.flats) + num(stats.houses) + num(stats.masters) + num(stats.services) + num(stats.jobs) + num(stats.deals)

/** Живой абзац и вопросы-ответы для страницы города: только из данных, без выдумок. */
function cityTexts(city, where, stats) {
  const flats = num(stats.flats)
  const long = num(stats.rent_long)
  const daily = num(stats.rent_daily)
  const sale = num(stats.sale)
  const houses = num(stats.houses)
  const masters = num(stats.masters)
  const services = num(stats.services)
  const jobs = num(stats.jobs)
  const deals = num(stats.deals)
  const total = flats + masters + services + jobs + deals

  const parts = []
  if (flats) {
    const kinds = []
    if (long) kinds.push(`${long} на длительный срок`)
    if (daily) kinds.push(`${daily} посуточно`)
    if (sale) kinds.push(`${sale} на продажу`)
    parts.push(`${flats} ${pluralRu(flats, 'квартира', 'квартиры', 'квартир')}${kinds.length ? ` (${kinds.join(', ')})` : ''}`)
  }
  if (houses) parts.push(`${houses} ${pluralRu(houses, 'дом', 'дома', 'домов')}`)
  if (masters) parts.push(`${masters} ${pluralRu(masters, 'мастер', 'мастера', 'мастеров')}`)
  if (services) parts.push(`${services} ${pluralRu(services, 'услуга', 'услуги', 'услуг')}`)
  if (jobs) parts.push(`${jobs} ${pluralRu(jobs, 'вакансия', 'вакансии', 'вакансий')}`)
  if (deals) parts.push(`${deals} ${pluralRu(deals, 'акция', 'акции', 'акций')}`)

  const lead = `В ${where} ${total} ${pluralRu(total, 'активное объявление', 'активных объявления', 'активных объявлений')}`
  const intro = parts.length ? `${lead}: ${parts.join(', ')}.` : `${lead}.`

  // Порог отсекает битые цены парсера: «от 5 BYN в месяц» в сниппете убивает переходы.
  const minLong = Number(stats.min_long_price) >= 50 ? Math.round(Number(stats.min_long_price)) : null
  const minDaily = Number(stats.min_daily_price) >= 10 ? Math.round(Number(stats.min_daily_price)) : null

  const priceParts = []
  if (minLong) priceParts.push(`на длительный срок - от ${minLong} BYN в месяц`)
  if (minDaily) priceParts.push(`посуточно - от ${minDaily} BYN за ночь`)
  const prices = priceParts.length
    ? `Аренда ${priceParts.join(', ')}. Цены указаны владельцами и меняются вместе с объявлениями.`
    : ''

  const rentAnswer = minLong
    ? `Долгосрочная аренда в ${where} начинается от ${minLong} BYN в месяц${
        minDaily ? `, посуточная - от ${minDaily} BYN за ночь` : ''
      }. Точную цену и условия уточняйте у владельца по телефону из объявления.`
    : daily
      ? `Сейчас в ${where} есть только посуточные варианты. Объявления на длительный срок появляются регулярно, раздел обновляется автоматически.`
      : `Жилья в аренду в ${where} пока нет. Как только появятся объявления, они сразу окажутся на этой странице.`

  const faq = [
    [`Сколько стоит снять квартиру в ${where}?`, rentAnswer],
    [
      `Есть ли в ${where} работа?`,
      jobs
        ? `Да, сейчас в ${where} ${jobs} ${pluralRu(jobs, 'вакансия', 'вакансии', 'вакансий')}. Зарплаты указаны в белорусских рублях, отклик - напрямую работодателю.`
        : `Вакансий в ${where} пока нет. Раздел обновляется каждый день, поэтому стоит заглянуть позже.`,
    ],
    [
      `Как разместить объявление в ${where}?`,
      `Бесплатно и без посредников: нажмите «Подать объявление», выберите город ${city} и заполните пару полей. Объявление появится на сайте сразу, а через несколько минут попадёт в поиск.`,
    ],
  ]

  return { intro, prices, faq, total }
}

export const SITEMAP_FILES = {
  pages: 'sitemap-pages.xml',
  apartments: 'sitemap-apartments.xml',
  services: 'sitemap-services.xml',
  deals: 'sitemap-deals.xml',
}

export async function generateSitemap(writeFile) {
  const day = (value) => (typeof value === 'string' && value.length >= 10 ? value.slice(0, 10) : null)
  const later = (left, right) => {
    const first = day(left)
    const second = day(right)
    if (!first) return second
    if (!second) return first
    return first >= second ? first : second
  }
  // created_at обновляется при ежедневном парсинге, поэтому дату изменения берём из content_changed_at.
  const itemDate = (item) => day(item.content_changed_at) ?? day(item.created_at)

  const group = { pages: [], apartments: [], services: [], deals: [] }
  const latest = { apartment: null, master: null, service: null, job: null, deal: null }
  const cityLatest = new Map()
  const cityTabLatest = new Map()
  const byCity = new Map()

  for (const kind of KINDS) {
    const items = await fetchListings(kind.table, kind.priceColumn)
    const target = group[kind.table === 'apartments' ? 'apartments' : kind.table === 'services' ? 'services' : 'deals']
    for (const item of items) {
      const stamp = itemDate(item)
      target.push({ loc: `${SITE_URL}${listingPath(kind.path, item)}`, lastmod: stamp })
      const bucket = byCity.get(item.city) ?? { apartment: 0, master: 0, service: 0, deal: 0 }
      const key =
        kind.path === 'service' ? (item.is_job ? 'job' : item.section === 'repair' ? 'master' : 'service') : kind.path
      bucket[key] = (bucket[key] ?? 0) + 1
      byCity.set(item.city, bucket)
      latest[key] = later(latest[key], stamp)
      if (item.city) {
        cityLatest.set(item.city, later(cityLatest.get(item.city), stamp))
        const tabKey = `${item.city}|${key}`
        cityTabLatest.set(tabKey, later(cityTabLatest.get(tabKey), stamp))
      }
    }
    console.log(`seo: ${items.length} ${kind.table} in sitemap`)
  }

  const latestAll = later(
    later(latest.apartment, latest.master),
    later(later(latest.service, latest.job), latest.deal),
  )
  const tabDate = {
    '': latestAll,
    '/apartments': latest.apartment,
    '/sale': latest.apartment,
    '/daily': latest.apartment,
    '/long-term': latest.apartment,
    '/houses': latest.apartment,
    '/houses/sale': latest.apartment,
    '/houses/long-term': latest.apartment,
    '/houses/daily': latest.apartment,
    '/masters': latest.master,
    '/services': latest.service,
    '/services/vacancies': latest.job,
    '/deals': latest.deal,
    '/privacy': STATIC_LAST_MODIFIED,
    '/terms': STATIC_LAST_MODIFIED,
  }
  for (const tab of TABS) {
    group.pages.push({ loc: `${SITE_URL}${tab.path || '/'}`, lastmod: tabDate[tab.path] ?? latestAll })
  }

  const citiesLatest = [...cityLatest.values()].reduce((acc, value) => later(acc, value), null)
  group.pages.push({ loc: `${SITE_URL}/cities`, lastmod: citiesLatest })

  const slugs = await loadCitySlugs()
  const stats = await fetchCityStats()
  let cityPages = 0
  for (const [city, bucket] of byCity) {
    const slug = slugs.get(city)
    if (!slug) continue
    const row = stats.get(city)
    const cityTotal = row
      ? cityTotalOf(row)
      : (bucket.apartment ?? 0) + (bucket.master ?? 0) + (bucket.service ?? 0) + (bucket.deal ?? 0)
    if (cityTotal < CITY_MIN_LISTINGS) continue
    group.pages.push({ loc: `${SITE_URL}/city/${slug}`, lastmod: cityLatest.get(city) })
    cityPages += 1
    for (const [tab, key] of [['masters', 'master'], ['services', 'service'], ['deals', 'deal']]) {
      if (!bucket[key]) continue
      group.pages.push({ loc: `${SITE_URL}/city/${slug}/${tab}`, lastmod: cityTabLatest.get(`${city}|${key}`) })
      cityPages += 1
    }
  }
  console.log(`seo: ${cityPages} city pages in sitemap`)

  const filterTargets = await collectFilterTargets()
  for (const target of filterTargets) {
    const stamp = target.items.reduce((acc, item) => later(acc, itemDate(item)), null)
    group.pages.push({ loc: `${SITE_URL}${target.path}`, lastmod: stamp })
  }
  console.log(`seo: ${filterTargets.length} filter pages in sitemap`)

  for (const [name, list] of Object.entries(group)) {
    const unique = new Map(list.map((entry) => [entry.loc, entry]))
    group[name] = [...unique.values()]
  }

  const total = Object.values(group).reduce((acc, list) => acc + list.length, 0)
  const index = []
  for (const [name, file] of Object.entries(SITEMAP_FILES)) {
    const entries = group[name]
    if (!entries.length) continue
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) => `  <url>
    <loc>${escapeXml(pageUrl(entry.loc))}</loc>${entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : ''}
  </url>`,
  )
  .join('\n')}
</urlset>
`
    await writeFile(`dist/${file}`, xml)
    const newest = entries.reduce((acc, entry) => later(acc, entry.lastmod), null)
    index.push({ file, newest })
  }

  const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index
  .map(
    (item) => `  <sitemap>
    <loc>${SITE_URL}/${item.file}</loc>${item.newest ? `\n    <lastmod>${item.newest}</lastmod>` : ''}
  </sitemap>`,
  )
  .join('\n')}
</sitemapindex>
`
  await writeFile('dist/sitemap.xml', indexXml)

  const robots = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /profile
Disallow: /edit
Disallow: /new
Disallow: /reports
Disallow: /auth

Sitemap: ${SITE_URL}/sitemap.xml

# Метки рекламных систем не создают новых страниц (директива Яндекса).
Clean-param: utm_source&utm_medium&utm_campaign&utm_term&utm_content&yclid&gclid&fbclid /
`
  await writeFile('dist/robots.txt', robots)
  return total
}

const CITY_SECTIONS = [
  {
    key: 'apartments',
    tab: '',
    title: 'Квартиры',
    heading: (where) => `Снять квартиру в ${where}`,
    pageTitle: (where) => `Снять квартиру в ${where} - аренда и продажа, фото и цены`,
    intro: (where, count) =>
      `${count} ${plural(count, 'объявление', 'объявления', 'объявлений')} в ${where}: аренда на длительный срок, посуточно и продажа квартир. Цены в белорусских рублях (BYN), контакты владельцев без посредников.`,
    description: (where, count) =>
      `Снять квартиру в ${where}: ${count} ${plural(count, 'объявление', 'объявления', 'объявлений')} об аренде и продаже с фото, ценами в BYN и контактами владельцев. Без комиссии и посредников.`,
    path: 'apartment',
  },
  { key: 'masters', tab: 'masters', title: 'Мастера', heading: (where) => `Мастера и ремонт в ${where}`, path: 'service' },
  { key: 'services', tab: 'services', title: 'Услуги', heading: (where) => `Бытовые услуги в ${where}`, path: 'service' },
  { key: 'deals', tab: 'deals', title: 'Акции', heading: (where) => `Скидки и акции в ${where}`, path: 'deal' },
]

const CATEGORY_LABELS = {
  remont: 'Ремонт квартир',
  santehnika: 'Сантехника',
  elektrika: 'Электрика',
  stroyka: 'Стройка и отделка',
  mebel: 'Мебель на заказ',
  plitka: 'Плитка и укладка',
  okna: 'Окна и двери',
  kondicionery: 'Кондиционеры',
  auto: 'Авто и сервис',
  beauty: 'Красота и бьюти',
  cargo: 'Грузоперевозки',
  tutors: 'Репетиторы',
  cleaning: 'Уборка',
  pets: 'Питомцы',
  events: 'Праздники и фото',
  other: 'Другое',
}

const ROOM_WORD = { 1: '1-комнатная', 2: '2-комнатная', 3: '3-комнатная' }

function plural(count, one, few, many) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

/** JSON для тега script: экранируем <, иначе текст объявления закроет тег раньше времени. */
const jsonLdString = (value) => JSON.stringify(value).replace(/</g, '\\u003c')

function breadcrumbJsonLd(crumbs) {
  return jsonLdString({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: `${SITE_URL}${crumb.path}`,
    })),
  })
}

function faqJsonLd(pairs) {
  return jsonLdString({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: pairs.map(([question, answer]) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  })
}

function breadcrumbHtml(crumbs) {
  const parts = crumbs.map((crumb, index) => {
    const isLast = index === crumbs.length - 1
    const label = escapeHtml(crumb.name)
    const link = isLast ? label : `<a href="${SITE_URL}${crumb.path}">${label}</a>`
    return index ? `<span aria-hidden="true"> › </span>${link}` : link
  })
  return `<nav style="font-size:13px;color:#64748b;margin-bottom:12px">${parts.join('')}</nav>`
}

function faqHtml(pairs) {
  if (!pairs.length) return ''
  const rows = pairs
    .map(([question, answer]) => `<h3 style="font-size:15px;margin:14px 0 4px">${escapeHtml(question)}</h3><p style="margin:0">${escapeHtml(answer)}</p>`)
    .join('')
  return `<h2 style="font-size:18px;margin:24px 0 0">Частые вопросы</h2>${rows}`
}

/** Страницы под частые запросы: «1-комнатная в Гомеле», «сантехника в Бресте». */
async function collectFilterTargets() {
  const slugs = await loadCitySlugs()
  const apartments = await fetchListings('apartments', 'price')
  const services = await fetchListings('services', 'price_from')
  const targets = []

  const roomBuckets = new Map()
  for (const item of apartments) {
    const rooms = Number(item.rooms)
    if (!rooms || rooms < 1 || rooms > 3) continue
    const key = `${item.city}|${rooms}`
    const bucket = roomBuckets.get(key) ?? []
    bucket.push(item)
    roomBuckets.set(key, bucket)
  }
  for (const [key, items] of roomBuckets) {
    if (items.length < 3) continue
    const [city, rooms] = key.split('|')
    const slug = slugs.get(city)
    if (!slug) continue
    targets.push({
      kind: 'apartment',
      city,
      slug,
      tab: 'apartments',
      rooms: Number(rooms),
      items,
      path: `/city/${slug}/apartments/${rooms}-komnatnye`,
      priority: '0.8',
    })
  }

  const serviceBuckets = new Map()
  for (const item of services) {
    const tab = item.section === 'repair' ? 'masters' : 'services'
    // «other» собирает вакансии, товары и пристрой животных: отдельная посадочная под неё бессмысленна.
    if (!item.category || item.category === 'other') continue
    const key = `${item.city}|${tab}|${item.category}`
    const bucket = serviceBuckets.get(key) ?? []
    bucket.push(item)
    serviceBuckets.set(key, bucket)
  }
  for (const [key, items] of serviceBuckets) {
    if (items.length < 3) continue
    const [city, tab, category] = key.split('|')
    const slug = slugs.get(city)
    if (!slug) continue
    targets.push({
      kind: 'service',
      city,
      slug,
      tab,
      category,
      items,
      path: `/city/${slug}/${tab}/${category}`,
      priority: '0.7',
    })
  }

  return targets
}

function filterPageCopy(target, where) {
  const count = target.items.length
  const prices = target.items
    .map((item) => Number(item.price ?? item.price_from))
    .filter((value) => Number.isFinite(value) && value > 0)
  const minPrice = prices.length ? Math.round(Math.min(...prices)) : null

  if (target.rooms) {
    const word = ROOM_WORD[target.rooms]
    return {
      heading: `${word} квартира в ${where}`,
      title: `${word} квартира в ${where} - ${count} ${plural(count, 'объявление', 'объявления', 'объявлений')} | ${SITE_NAME}`,
      description: `Аренда ${word.replace('-комнатная', '-комнатных')} квартир в ${where}: ${count} ${plural(count, 'актуальное объявление', 'актуальных объявления', 'актуальных объявлений')} с фото и телефоном.${minPrice ? ` Цены от ${minPrice} BYN в месяц.` : ''} Без посредников.`,
      intro: `${count} ${plural(count, 'объявление', 'объявления', 'объявлений')} ${word.replace('-комнатная', '-комнатной')} квартиры в ${where}. Фото, цена в BYN, район и контакты владельца.`,
      faq: [
        [
          `Сколько стоит ${word} квартира в ${where}?`,
          minPrice
            ? `Сейчас в базе ${count} ${plural(count, 'объявление', 'объявления', 'объявлений')}, минимальная цена - ${minPrice} BYN в месяц. Цены зависят от района, этажа и состояния квартиры.`
            : `В базе ${count} ${plural(count, 'объявление', 'объявления', 'объявлений')}; цена указана в каждом объявлении и зависит от района и состояния квартиры.`,
        ],
        [
          'Есть ли квартиры от собственников?',
          'Да. Объявления с пометкой «Собственник» публикуют владельцы - без комиссии агентству.',
        ],
        [
          'Как связаться с владельцем?',
          'В каждом объявлении есть телефон и кнопки Telegram/Viber. Позвонить можно без регистрации.',
        ],
      ],
    }
  }

  const label = CATEGORY_LABELS[target.category] ?? target.category
  const isMaster = target.tab === 'masters'
  return {
    heading: `${label} в ${where}`,
    title: `${label} в ${where} - ${count} ${isMaster ? plural(count, 'мастер', 'мастера', 'мастеров') : plural(count, 'предложение', 'предложения', 'предложений')} | ${SITE_NAME}`,
    description: `${label} в ${where}: ${count} ${isMaster ? plural(count, 'проверенный мастер', 'проверенных мастера', 'проверенных мастеров') : plural(count, 'актуальное предложение', 'актуальных предложения', 'актуальных предложений')}.${minPrice ? ` Цены от ${minPrice} BYN.` : ''} Фото работ, отзывы и телефон.`,
    intro: `${count} ${isMaster ? plural(count, 'мастер', 'мастера', 'мастеров') : plural(count, 'исполнитель', 'исполнителя', 'исполнителей')} по направлению «${label}» в ${where}. Цены, отзывы и контакты.`,
    faq: [
      [
        `Сколько стоит ${label.toLowerCase()} в ${where}?`,
        minPrice
          ? `Цены начинаются от ${minPrice} BYN. Точную стоимость мастер называет после уточнения объёма работ.`
          : 'Стоимость зависит от объёма работ - уточняйте у мастера по телефону.',
      ],
      [
        'Есть ли отзывы?',
        'Да, под карточкой мастера видны оценки и отзывы тех, кто уже заказывал работу.',
      ],
      [
        'Как заказать?',
        'Позвоните по номеру из объявления или напишите сообщение прямо на сайте - мастер ответит в переписке.',
      ],
    ],
  }
}

/** Заменяет canonical и og:url шаблона, чтобы в странице остался ровно один адрес. */
/** GitHub Pages отдаёт страницы только со слэшем на конце, без него отвечает 301. */
function pageUrl(url) {
  const clean = String(url).replace(/[?#].*$/, '')
  if (!clean || clean === SITE_URL) return `${SITE_URL}/`
  return clean.endsWith('/') ? clean : `${clean}/`
}

function setCanonical(html, url, extra = '') {
  const canonical = pageUrl(url)
  const head = `  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />${extra ? `\n  ${extra}` : ''}
  </head>`
  return html
    .replace(/\s*<link rel="canonical"[^>]*>/g, '')
    .replace(/\s*<meta\s+property="og:url"[^>]*>/g, '')
    .replace('</head>', head)
}

const STATIC_CSS = `
  body{background:#f1f5f9;color:#0f172a;margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  .pr-top{background:#fff;border-bottom:1px solid #e2e8f0}
  .pr-top-in{max-width:1100px;margin:0 auto;padding:10px 16px;display:flex;align-items:center;gap:10px}
  .pr-logo{width:32px;height:32px;border-radius:10px;display:block}
  .pr-name{font-size:15px;font-weight:800;letter-spacing:-.01em;white-space:nowrap}
  .pr-city{margin-left:auto;font-size:12.5px;font-weight:600;color:#334155;background:#f1f5f9;border-radius:999px;padding:7px 12px}
  .pr-cta{background:#2563eb;color:#fff;text-decoration:none;font-size:13px;font-weight:700;border-radius:10px;padding:9px 14px;white-space:nowrap}
  @media(max-width:430px){.pr-city{display:none}.pr-cta{font-size:12.5px;padding:8px 12px}}
  .pr-main{max-width:860px;margin:0 auto;padding:16px 16px 40px}
  .pr-crumbs{font-size:12px;color:#64748b;margin:6px 0 10px}
  .pr-crumbs a{color:#64748b;text-decoration:none}
  .pr-h1{font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-.02em;margin:0 0 8px}
  .pr-lead{font-size:14px;line-height:1.6;color:#475569;margin:0 0 8px}
  .pr-grid{display:grid;grid-template-columns:1fr;gap:10px;margin:16px 0 8px;padding:0;list-style:none}
  @media(min-width:640px){.pr-grid{grid-template-columns:1fr 1fr}}
  .pr-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:12px 14px}
  .pr-card a{color:#0f172a;text-decoration:none;font-size:13.5px;font-weight:600;line-height:1.35;display:block}
  .pr-price{display:block;margin-top:6px;font-size:13px;font-weight:800;color:#1d4ed8}
  .pr-lead-price{margin:0 0 10px;font-size:22px;font-weight:800;color:#0f172a}
  .pr-specs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;font-size:13px;color:#334155;padding:0;list-style:none}
  .pr-specs li{background:#f1f5f9;border-radius:8px;padding:6px 10px}
  .pr-h2{font-size:17px;font-weight:800;margin:22px 0 6px}
  .pr-faq{border-top:1px solid #e2e8f0;padding:10px 0}
  .pr-faq summary{font-size:13.5px;font-weight:600;cursor:pointer}
  .pr-faq p{font-size:13px;line-height:1.6;color:#475569;margin:6px 0 0}
  .pr-links{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0;padding:0;list-style:none}
  .pr-links a{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:600;color:#1e293b;background:#fff;border:1px solid #e2e8f0;border-radius:999px;padding:7px 11px;text-decoration:none}
  .pr-links span{color:#2563eb;font-size:11.5px;font-weight:800}
  .pr-links .empty{font-size:12.5px;color:#94a3b8;padding:7px 0}
  .pr-region{margin:0 0 14px}
  .pr-foot{max-width:860px;margin:0 auto;padding:0 16px 32px;font-size:12px;color:#94a3b8}
`

/** Статичная разметка для пререндера: тот же вид, что у приложения, чтобы не было вспышки голого текста. */
function cardsHtml(items, kindPath, limit = 24) {
  return items
    .slice(0, limit)
    .map((item) => {
      const price = item.price ?? item.price_from
      const priceLabel = price ? `${Math.round(price)} BYN` : ''
      return `<li class="pr-card"><a href="${SITE_URL}${listingPath(kindPath, item)}">${escapeHtml(item.title)}</a>${
        priceLabel ? ` <div class="pr-price">${priceLabel}</div>` : ''
      }</li>`
    })
    .join('')
}

function staticBody({
  heading,
  lead = '',
  intro,
  items = [],
  itemsLimit = 24,
  kindPath = 'apartment',
  groups = [],
  crumbs = [],
  faq = [],
  city,
  extra = '',
}) {
  const cards = cardsHtml(items, kindPath, itemsLimit)
  const groupsHtml = groups
    .filter((group) => group.items.length)
    .map(
      (group) =>
        `<h2 class="pr-h2">${escapeHtml(group.title)}</h2><ul class="pr-grid">${cardsHtml(
          group.items,
          group.kindPath,
          group.limit ?? 12,
        )}</ul>`,
    )
    .join('')

  const crumbHtml = crumbs.length
    ? `<nav class="pr-crumbs">${crumbs
        .map((crumb) => `<a href="${SITE_URL}${crumb.path}">${escapeHtml(crumb.name)}</a>`)
        .join(' / ')}</nav>`
    : ''

  const faqHtmlBlock = faq.length
    ? `<h2 class="pr-h2">Частые вопросы</h2>${faq
        .map(
          ([question, answer]) =>
            `<details class="pr-faq"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`,
        )
        .join('')}`
    : ''

  return `<div class="pr-top"><div class="pr-top-in">
  <img class="pr-logo" src="${SITE_URL}/icons/icon-192.png" alt="" width="32" height="32">
  <span class="pr-name">${escapeHtml(SITE_NAME)}</span>
  ${city ? `<span class="pr-city">${escapeHtml(city)}</span>` : ''}
  <a class="pr-cta" href="${SITE_URL}/new">Подать объявление</a>
</div></div>
<main class="pr-main">
${crumbHtml}
<h1 class="pr-h1">${escapeHtml(heading)}</h1>
${lead}
${intro ? `<p class="pr-lead">${escapeHtml(intro)}</p>` : ''}
${cards ? `<ul class="pr-grid">${cards}</ul>` : ''}
${groupsHtml}
${faqHtmlBlock}
${extra}
</main>
<div class="pr-foot">Бесплатные объявления Беларуси. Квартиры, мастера, услуги и вакансии в городах. <a href="${SITE_URL}/cities/">Все города</a> · <a href="${SITE_URL}/terms/">Условия</a> · <a href="${SITE_URL}/privacy/">Конфиденциальность</a></div>`
}

function withStaticCss(html) {
  return html.replace('</head>', `<style>${STATIC_CSS}</style></head>`)
}

/** Города, для которых реально создана страница: на остальные ссылки не ставим (иначе 404). */
const cityPageSlugs = new Set()

/** Подстраницы города (/city/<slug>/apartments/1-komnatnye и т.п.): на них ссылается страница города. */
const citySubpages = new Map()

/** Города, чьи страницы открыты индексации: только на них ведём ссылки. */
const indexableCitySlugs = new Set()

function cityLinksHtml(cities, slugs, stats) {
  const rows = cities
    .map((city) => ({ city, slug: slugs.get(city), total: stats.get(city) ? cityTotalOf(stats.get(city)) : 0 }))
    .filter((row) => row.slug && row.total >= CITY_MIN_LISTINGS && cityPageSlugs.has(row.slug))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
  if (!rows.length) return ''
  return `<h2 class="pr-h2">Города рядом</h2><ul class="pr-links">${rows
    .map(
      (row) =>
        `<li><a href="${SITE_URL}/city/${row.slug}/">${escapeHtml(row.city)} <span>${row.total}</span></a></li>`,
    )
    .join('')}</ul>`
}

function subpagesHtml(slug) {
  const rows = citySubpages.get(slug) || []
  if (!rows.length) return ''
  return `<h2 class="pr-h2">Разделы города</h2><ul class="pr-links">${rows
    .map((row) => `<li><a href="${SITE_URL}${row.path}/">${escapeHtml(row.label)}</a></li>`)
    .join('')}</ul>`
}

function renderCityPage(
  shell,
  { title, description, url, heading, intro, items, kindPath, crumbs = [], faq = [], noindex = false, extra = '' },
) {
  const body = staticBody({ heading, intro, items, kindPath, crumbs, faq, city: crumbs[1]?.name, extra })
  const html = shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
    )
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
  const htmlIndexed = noindex
    ? html.replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/, '<meta name="robots" content="noindex, follow" />')
    : html
  const itemList = items.length
    ? jsonLdString({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        numberOfItems: items.length,
        itemListElement: items.slice(0, 20).map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: `${SITE_URL}${listingPath(kindPath, item)}`,
          name: item.title,
        })),
      })
    : ''
  const jsonBlocks = [crumbs.length ? breadcrumbJsonLd(crumbs) : '', faq.length ? faqJsonLd(faq) : '', itemList]
    .filter(Boolean)
    .map((json) => `<script type="application/ld+json">${json}</script>`)
    .join('\n  ')
  return setCanonical(withStaticCss(htmlIndexed), url, jsonBlocks)
}

/**
 * Выкидывает из карты сайта адреса, которых нет на диске или которые закрыты
 * от индексации. Карта собирается до пререндера, поэтому без этой проверки в
 * неё попадали архивные объявления с noindex и страницы, которые не создались.
 */
export async function pruneSitemap(readFile, writeFile) {
  const later = (left, right) => {
    if (!left) return right
    if (!right) return left
    return left >= right ? left : right
  }
  const index = []
  let kept = 0
  let noindex = 0
  let missing = 0

  for (const file of Object.values(SITEMAP_FILES)) {
    let xml
    try {
      xml = await readFile(`dist/${file}`, 'utf8')
    } catch {
      continue
    }
    const blocks = xml.match(/ {2}<url>[\s\S]*?<\/url>/g) ?? []
    const survivors = []
    for (const block of blocks) {
      const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1]
      if (!loc) continue
      const rel = loc.replace(SITE_URL, '').replace(/^\/|\/$/g, '')
      let html
      try {
        html = await readFile(rel ? `dist/${rel}/index.html` : 'dist/index.html', 'utf8')
      } catch {
        missing += 1
        continue
      }
      const robots = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i)?.[1] ?? ''
      if (/noindex/i.test(robots)) {
        noindex += 1
        continue
      }
      survivors.push(block)
    }
    kept += survivors.length
    if (!survivors.length) continue
    await writeFile(
      `dist/${file}`,
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${survivors.join('\n')}\n</urlset>\n`,
    )
    const newest = survivors.reduce((acc, block) => later(acc, block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]), null)
    index.push({ file, newest })
  }

  const indexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index
  .map(
    (item) => `  <sitemap>
    <loc>${SITE_URL}/${item.file}</loc>${item.newest ? `\n    <lastmod>${item.newest}</lastmod>` : ''}
  </sitemap>`,
  )
  .join('\n')}
</sitemapindex>
`
  await writeFile('dist/sitemap.xml', indexXml)
  console.log(`seo: sitemap pruned, kept ${kept}, noindex ${noindex}, missing ${missing}`)
  return { kept, noindex, missing }
}

/** Городские страницы: /city/grodno, /city/grodno/masters и т. д. */
export async function prerenderCities(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  const slugs = await loadCitySlugs()
  const overrides = await loadCityIn()
  const stats = await fetchCityStats()
  const regions = await loadRegions()
  const regionOf = new Map()
  for (const region of regions) for (const city of region.cities) regionOf.set(city, region.cities)
  const nearbyHtml = (city) => cityLinksHtml(regionOf.get(city) ?? [], slugs, stats)

  const buckets = new Map()
  const put = (city, key, item) => {
    const bucket = buckets.get(city) ?? { apartments: [], masters: [], services: [], deals: [] }
    bucket[key].push(item)
    buckets.set(city, bucket)
  }

  for (const item of await fetchListings('apartments', 'price')) put(item.city, 'apartments', item)
  for (const item of await fetchListings('services', 'price_from')) {
    // вакансии живут в отдельном разделе и в услуги города не подмешиваются
    if (item.is_job) continue
    put(item.city, item.section === 'repair' ? 'masters' : 'services', item)
  }
  for (const item of await fetchListings('local_deals', null)) put(item.city, 'deals', item)

  cityPageSlugs.clear()
  for (const city of buckets.keys()) {
    const slug = slugs.get(city)
    if (slug) cityPageSlugs.add(slug)
  }

  let pages = 0
  for (const [city, bucket] of buckets) {
    const slug = slugs.get(city)
    if (!slug) continue
    const where = cityIn(city, overrides)

    const row = stats.get(city)
    // Разделы города рисуются ниже, но ссылки на них нужны уже на самой странице города.
    for (const section of CITY_SECTIONS) {
      if (!bucket[section.key].length) continue
      const path = `/city/${slug}${section.tab ? `/${section.tab}` : ''}`
      const list = (citySubpages.get(slug) || []).filter((row) => row.path !== path)
      list.push({ path, label: section.heading(where) })
      citySubpages.set(slug, list)
    }
    const fallbackTotal = bucket.apartments.length + bucket.masters.length + bucket.services.length + bucket.deals.length
    const texts = row ? cityTexts(city, where, row) : null
    const cityIntro = texts
      ? texts.prices
        ? `${texts.intro} ${texts.prices}`
        : texts.intro
      : `${fallbackTotal} объявлений в ${where}. Цены в белорусских рублях, контакты продавцов без посредников.`

    const baseItems = bucket.apartments.length
      ? []
      : [...bucket.masters, ...bucket.services, ...bucket.deals]
    if (baseItems.length) {
      const heading = `Объявления в ${where}`
      const html = renderCityPage(shell, {
        title: `${heading} - квартиры, мастера и услуги | ${SITE_NAME}`,
        description: `Все объявления в ${where}: ${baseItems.length} актуальных предложений с фото, ценами и контактами. Квартиры от собственников, мастера и услуги рядом.`,
        url: `${SITE_URL}/city/${slug}`,
        heading,
        intro: cityIntro,
        items: baseItems,
        kindPath: bucket.apartments.length ? 'apartment' : bucket.masters.length ? 'service' : 'service',
        faq: texts ? texts.faq : [],
        extra: nearbyHtml(city) + subpagesHtml(slug),
        crumbs: [
          { name: 'Главная', path: '/' },
          { name: city, path: `/city/${slug}` },
        ],
      })
      await mkdir(`dist/city/${slug}`, { recursive: true })
      await writeFile(`dist/city/${slug}/index.html`, html)
      pages += 1
    }

    for (const section of CITY_SECTIONS) {
      const items = bucket[section.key]
      if (!items.length) continue
      const suffix = section.tab ? `/${section.tab}` : ''
      const url = `${SITE_URL}/city/${slug}${suffix}`
      const heading = section.heading(where)
      const title = `${section.pageTitle ? section.pageTitle(where) : `${heading} - объявления с фото и ценами`} | ${SITE_NAME}`
      const description = section.description
        ? section.description(where, items.length)
        : `${section.title} в ${where}: ${items.length} актуальных объявлений с фото, ценами и контактами. Обновляется автоматически.`
      const sectionIntro = section.intro
        ? section.intro(where, items.length)
        : `${items.length} объявлений в ${where}. Цены в белорусских рублях, контакты продавцов без посредников.`
      const html = renderCityPage(shell, {
        title,
        description,
        url,
        heading,
        intro: suffix ? sectionIntro : cityIntro,
        items,
        kindPath: section.path,
        faq: suffix || !texts ? [] : texts.faq,
        extra: nearbyHtml(city) + subpagesHtml(slug),
        crumbs: [
          { name: 'Главная', path: '/' },
          { name: city, path: `/city/${slug}` },
          { name: section.title, path: `/city/${slug}${suffix}` },
        ],
      })
      await mkdir(`dist/city/${slug}${suffix}`, { recursive: true })
      await writeFile(`dist/city/${slug}${suffix}/index.html`, html)
      pages += 1
    }
  }
  // В городе объявления были, но сейчас не проходят фильтр (нет контактов и т.п.):
  // страница остаётся, чтобы старые ссылки из поиска не отдавали 404. Закрыта от индексации.
  let stubs = 0
  for (const [city, row] of stats) {
    const slug = slugs.get(city)
    if (!slug || buckets.has(city) || cityTotalOf(row) < CITY_MIN_LISTINGS) continue
    const where = cityIn(city, overrides)
    const heading = `Объявления в ${where}`
    const html = renderCityPage(shell, {
      title: `${heading} - квартиры, мастера и услуги | ${SITE_NAME}`,
      description: `Объявления в ${where}: квартиры, дома, мастера и услуги. Сейчас новые предложения не опубликованы - смотрите соседние города.`,
      url: `${SITE_URL}/city/${slug}`,
      heading,
      intro: `Сейчас в ${where} нет опубликованных объявлений. Посмотрите соседние города: там есть квартиры от собственников, мастера и бытовые услуги с ценами и контактами.`,
      items: [],
      kindPath: 'apartment',
      noindex: true,
      extra: nearbyHtml(city),
      crumbs: [
        { name: 'Главная', path: '/' },
        { name: city, path: `/city/${slug}` },
      ],
    })
    await mkdir(`dist/city/${slug}`, { recursive: true })
    await writeFile(`dist/city/${slug}/index.html`, html)
    stubs += 1
  }
  if (stubs) console.log(`seo: ${stubs} city stubs without listings`)

  return pages
}

/** Страницы под запросы: /city/gomel/apartments/1-komnatnye, /city/brest/masters/santehnika. */
export async function prerenderFilterPages(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  const overrides = await loadCityIn()
  const targets = await collectFilterTargets()
  let pages = 0

  for (const target of targets) {
    const where = cityIn(target.city, overrides)
    const copy = filterPageCopy(target, where)
    const sectionName = target.rooms ? 'Квартиры' : target.tab === 'masters' ? 'Мастера' : 'Услуги'
    const sectionPath = target.rooms ? '/apartments' : `/${target.tab}`

    const html = renderCityPage(shell, {
      title: copy.title,
      description: copy.description,
      url: `${SITE_URL}${target.path}`,
      heading: copy.heading,
      intro: copy.intro,
      items: target.items,
      kindPath: target.kind,
      crumbs: [
        { name: 'Главная', path: '/' },
        { name: sectionName, path: sectionPath },
        { name: target.city, path: `/city/${target.slug}` },
        { name: copy.heading, path: target.path },
      ],
      faq: copy.faq,
    })

    const dir = `dist${target.path}`
    await mkdir(dir, { recursive: true })
    await writeFile(`${dir}/index.html`, html)
    const list = citySubpages.get(target.slug) || []
    list.push({ path: target.path, label: copy.heading })
    citySubpages.set(target.slug, list)
    pages += 1
  }

  return pages
}

/** Старые ссылки без слов из заголовка ведут на канонический адрес, чтобы ничего не ломалось. */
async function writeShortAlias({ kind, item, url, title, description, image, mkdir, writeFile }) {
  const aliasDir = `dist/listing/${kind.path}/${item.id}`
  if (aliasDir === `dist${listingPath(kind.path, item)}`.replace(/\/$/, '')) return
  await mkdir(aliasDir, { recursive: true })
  await writeFile(
    `${aliasDir}/index.html`,
    `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(item.title)}</title>` +
      `<link rel="canonical" href="${url}">` +
      `<meta name="robots" content="noindex, follow" />` +
      `<meta property="og:type" content="article" />` +
      `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />` +
      `<meta property="og:title" content="${escapeHtml(title)}" />` +
      `<meta property="og:description" content="${escapeHtml(description)}" />` +
      `<meta property="og:image" content="${escapeHtml(image)}" />` +
      `<meta property="og:url" content="${SITE_URL}/listing/${kind.path}/${item.id}/" />` +
      `<meta name="twitter:card" content="summary_large_image" />` +
      `<meta http-equiv="refresh" content="0; url=${listingPath(kind.path, item)}">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1"></head>` +
      `<body><p><a href="${listingPath(kind.path, item)}">${escapeHtml(item.title)}</a></p>` +
      `<script>location.replace(${jsonLdString(listingPath(kind.path, item))})</script></body></html>`,
  )
}

export async function prerenderArchivedListings(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  let total = 0
  const slugs = await loadCitySlugs()
  for (const kind of KINDS) {
    const items = await fetchListings(kind.table, kind.priceColumn, { archived: true })
    for (const item of items) {
      const title = listingSeoTitle(item, SITE_NAME, true)
      const slug = slugs.get(item.city)
      const cityHref = slug ? `${SITE_URL}/city/${slug}/` : `${SITE_URL}/cities/`
      const sectionHref = `${SITE_URL}${kind.path === 'apartment' ? '/apartments/' : kind.path === 'service' ? '/services/' : '/deals/'}`
      const address = (item.address || '').replace(/\s+/g, ' ').trim()
      const description = `Объявление «${item.title}»${address ? ` (${address})` : ''} в ${item.city} снято с публикации: контакты скрыты, страница остаётся доступной по прямой ссылке.`
      const cover = firstPhoto(item)
      const image = cover ? socialImageUrl(cover) : `${SITE_URL}/icons/og-image.png`
      const body = `<div style="max-width:880px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif"><p style="display:inline-block;background:#fef3c7;color:#78350f;padding:8px 12px;border-radius:10px;font-size:13px">Объявление снято с публикации</p><h1 style="font-size:22px;margin:12px 0 4px">${escapeHtml(item.title)}</h1><p style="color:#475569;margin:0 0 12px">${escapeHtml(item.city)} · ${escapeHtml(kind.label)}</p><p style="line-height:1.6;color:#334155">Контакты этого объявления больше не показываются. Посмотрите похожие предложения в разделе «${escapeHtml(kind.label)}».</p><p style="line-height:1.6"><a href="${cityHref}">Все объявления в ${escapeHtml(item.city)}</a> · <a href="${sectionHref}">${escapeHtml(kind.label)} по всей Беларуси</a></p></div>`
      const html = shell
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
          `<meta name="description" content="${escapeHtml(description)}" />`,
        )
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
          `<meta property="og:title" content="${escapeHtml(title)}" />`,
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
          `<meta property="og:description" content="${escapeHtml(description)}" />`,
        )
        .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/, `<meta property="og:image" content="${escapeHtml(image)}" />`)
        .replace('<div id="root"></div>', `<div id="root">${body}</div>`)

      const archivedDays = item.archived_at
        ? (Date.now() - new Date(item.archived_at).getTime()) / 86400000
        : null
      const robots =
        archivedDays !== null && Number.isFinite(archivedDays) && archivedDays <= ARCHIVED_INDEX_DAYS
          ? 'index,follow,max-image-preview:large'
          : 'noindex, follow'
      const htmlWithRobots = html.replace(
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
        `<meta name="robots" content="${robots}" />`,
      )

      const dir = `dist${listingPath(kind.path, item)}`
      await mkdir(dir, { recursive: true })
      // Канонический адрес - сама страница, а не главная из общей оболочки.
      const url = `${SITE_URL}${listingPath(kind.path, item)}`
      await writeFile(`${dir}index.html`, setCanonical(htmlWithRobots, url))
      await writeShortAlias({ kind, item, url, title, description, image, mkdir, writeFile })
      total += 1
    }
  }
  return total
}

async function prerenderLegal(readFile, writeFile, mkdir, page) {
  const shell = await readFile('dist/index.html', 'utf8')
  const fallback = await readFile(page.fallback, 'utf8')

  let text = fallback
  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/site_settings?select=${page.column}&id=eq.main`,
        { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } },
      )
      if (response.ok) {
        const [row] = await response.json()
        if (row?.[page.column]?.trim()) text = row[page.column]
      }
    } catch (error) {
      console.warn(`seo: ${page.path} settings -> ${error.message}`)
    }
  }

  const blocks = []
  let list = null
  let paragraph = []
  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(`<p>${escapeHtml(paragraph.join(' '))}</p>`)
      paragraph = []
    }
  }
  const flushList = () => {
    if (list) {
      blocks.push(`<ul>${list.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`)
      list = null
    }
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      flushParagraph()
      flushList()
      continue
    }
    if (line.startsWith('## ')) {
      flushParagraph()
      flushList()
      blocks.push(`<h2>${escapeHtml(line.slice(3).trim())}</h2>`)
      continue
    }
    if (line.startsWith('- ') || line.startsWith('- ')) {
      flushParagraph()
      list ??= []
      list.push(line.slice(2).trim())
      continue
    }
    flushList()
    paragraph.push(line)
  }
  flushParagraph()
  flushList()

  const { title, description } = page
  const url = `${SITE_URL}${page.path}`

  const html = shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
    )
    .replace(
      '<div id="root"></div>',
      `<div id="root"><div style="max-width:820px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif"><h1 style="font-size:22px">${escapeHtml(page.h1)}</h1>${blocks.join('')}</div></div>`,
    )
  await mkdir(`dist${page.path}`, { recursive: true })
  await writeFile(`dist${page.path}/index.html`, setCanonical(html, url))
  return true
}

/** Внутренние ссылки приводим к виду canonical - со слэшем на конце, иначе GitHub Pages отвечает 301. */
export async function normalizeInternalLinks({ readdir, readFile, writeFile }) {
  const fileLike = /\.(xml|txt|json|png|jpe?g|webp|svg|ico|js|css|webmanifest|pdf)$/i
  let files = 0
  let changed = 0
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = `${dir}/${entry.name}`
      if (entry.isDirectory()) {
        await walk(full)
        continue
      }
      if (!entry.name.endsWith('.html')) continue
      files += 1
      const html = await readFile(full, 'utf8')
      const next = html.replace(/href="((?:https:\/\/avizo\.by)?\/[^"#?]*?)"/g, (match, url) => {
        const path = url.replace('https://avizo.by', '')
        if (path.endsWith('/') || fileLike.test(path)) return match
        return `href="${url}/"`
      })
      if (next !== html) {
        await writeFile(full, next)
        changed += 1
      }
    }
  }
  await walk('dist')
  return { files, changed }
}

export async function prerenderPrivacy(readFile, writeFile, mkdir) {
  return prerenderLegal(readFile, writeFile, mkdir, {
    path: '/privacy',
    column: 'privacy_body',
    fallback: 'src/lib/privacy-policy.md',
    title: `Политика конфиденциальности | ${SITE_NAME}`,
    h1: 'Политика конфиденциальности',
    description: `Какие данные собирает ${SITE_NAME}, зачем они нужны, кому передаются, сколько хранятся и как отозвать согласие на обработку.`,
  })
}

export async function prerenderTerms(readFile, writeFile, mkdir) {
  return prerenderLegal(readFile, writeFile, mkdir, {
    path: '/terms',
    column: 'terms_body',
    fallback: 'src/lib/terms.md',
    title: `Пользовательское соглашение | ${SITE_NAME}`,
    h1: 'Пользовательское соглашение',
    description: `Правила использования ${SITE_NAME}: что можно размещать, что запрещено, как удаляются объявления и как связаться с администрацией.`,
  })
}

export async function prerenderListings(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  const slugs = await loadCitySlugs()
  let total = 0
  for (const kind of KINDS) {
    const items = await fetchListings(kind.table, kind.priceColumn)
    const byCity = new Map()
    for (const item of items) {
      const bucket = byCity.get(item.city) || []
      bucket.push(item)
      byCity.set(item.city, bucket)
    }
    for (const item of items) {
      const title = listingSeoTitle(item, SITE_NAME)
      const description = listingSeoDescription(item, SITE_NAME, kind.label)
      const url = `${SITE_URL}${listingPath(kind.path, item)}`
      const cover = firstPhoto(item)
      const image = cover ? socialImageUrl(cover) : `${SITE_URL}/icons/og-image.png`

      const ratingValue = Number(item.rating)
      const reviewsCount = Number(item.reviews_count)
      const jsonLd = jsonLdString({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: item.title,
        description,
        image: [image],
        url,
        brand: { '@type': 'Brand', name: SITE_NAME },
        ...(reviewsCount > 0 && ratingValue > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue,
                reviewCount: reviewsCount,
                bestRating: 5,
                worstRating: 1,
              },
            }
          : {}),
        ...(kind.priceColumn && item[kind.priceColumn]
          ? {
              offers: {
                '@type': 'Offer',
                price: Math.round(Number(item[kind.priceColumn])),
                priceCurrency: 'BYN',
                availability: 'https://schema.org/InStock',
                url,
              },
            }
          : {}),
      })
      const sectionPath = kind.path === 'apartment' ? '/apartments' : kind.path === 'service' ? '/services' : '/deals'
      const citySlug = slugs.get(item.city)
      const crumbs = [
        { name: 'Главная', path: '/' },
        { name: kind.label, path: sectionPath },
        ...(citySlug ? [{ name: item.city, path: `/city/${citySlug}` }] : []),
        { name: item.title, path: listingPath(kind.path, item) },
      ]
      const crumbsJsonLd = breadcrumbJsonLd(crumbs)

      const html = shell
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
        .replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
          `<meta name="description" content="${escapeHtml(description)}" />`,
        )
        .replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
          `<meta property="og:title" content="${escapeHtml(title)}" />`,
        )
        .replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
          `<meta property="og:description" content="${escapeHtml(description)}" />`,
        )
        .replace(
          /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/,
          `<meta property="og:image" content="${escapeHtml(image)}" />`,
        )

        .replace(
          '<div id="root"></div>',
          `<div id="root">${staticBody({
            heading: item.title,
            lead: listingLead(kind, item),
            intro: description,
            crumbs,
            city: item.city,
            groups: [
              {
                title: `Другие объявления в ${item.city}`,
                items: relatedInBucket(byCity.get(item.city) || [], item),
                kindPath: kind.path,
                limit: 8,
              },
            ],
          })}</div>`,
        )

      const dir = `dist${listingPath(kind.path, item)}`
      await mkdir(dir, { recursive: true })
      await writeFile(
        `${dir}index.html`,
        withStaticCss(
          setCanonical(
            html,
            url,
            `<script type="application/ld+json" data-seo="page">${jsonLd}</script>\n  <script type="application/ld+json">${crumbsJsonLd}</script>`,
          ),
        ),
      )
      await writeShortAlias({ kind, item, url, title, description, image, mkdir, writeFile })
      total += 1
    }
  }
  return total
}

const SECTIONS = [
  {
    dir: 'apartments',
    kind: 0,
    title: `Квартиры в Беларуси: продажа и аренда от собственников | ${SITE_NAME}`,
    description:
      'Квартиры в Беларуси: продажа, долгосрочная и посуточная аренда от собственников. Фото, цены в BYN, район и телефон владельца. Без комиссии.',
    heading: 'Квартиры в Беларуси',
    intro: 'Продажа, долгосрочная и посуточная аренда квартир в Беларуси: фото, цены в BYN и контакты владельцев.',
    faq: [
      ['Что есть в разделе «Квартиры»?', 'В ленте собраны продажа, долгосрочная и посуточная аренда. Отдельные разделы: «Продажа», «Долгосрочная аренда» и «На сутки».'],
      ['Сколько стоит аренда квартиры в Беларуси?', 'В Минске однокомнатные квартиры сдаются примерно от 300-400 BYN, в областных городах - дешевле. Цена зависит от города, района и состояния квартиры.'],
      ['Можно ли снять квартиру без посредников?', 'Да, объявления с пометкой «Собственник» публикуют владельцы. Комиссию за просмотр мы не берём.'],
      ['Как забронировать квартиру?', 'Позвоните владельцу по номеру из объявления или напишите в Telegram/Viber - контакты указаны в карточке.'],
    ],
  },
  {
    dir: 'sale',
    kind: 0,
    match: (item) => item.deal_type === 'sale',
    title: `Продажа квартир в Беларуси | ${SITE_NAME}`,
    description:
      'Квартиры на продажу в городах Беларуси: фото, цена в BYN, площадь, этаж и телефон продавца. Вторичка и новостройки.',
    heading: 'Продажа квартир в Беларуси',
    intro: 'Квартиры на продажу от собственников и застройщиков: фото, цена, площадь и контакты.',
    faq: [
      ['Сколько стоит квартира в Минске?', 'Однокомнатные квартиры в Минске начинаются примерно от 50-60 тысяч долларов в эквиваленте, цена зависит от района и состояния.'],
      ['Можно ли купить квартиру без посредников?', 'Да, часть объявлений публикуют сами собственники - с ними можно связаться напрямую.'],
      ['Как проверить квартиру перед покупкой?', 'Запросите документы на квартиру, выписку из ЕГРН и осмотрите объект лично перед сделкой.'],
    ],
  },
  {
    dir: 'daily',
    kind: 0,
    match: (item) => item.deal_type === 'rent_daily' && item.property_type !== 'house',
    title: `Квартиры на сутки в Беларуси | ${SITE_NAME}`,
    description:
      'Посуточная аренда квартир в городах Беларуси: фото, цена за сутки в BYN, адрес и телефон хозяина. Без комиссии.',
    heading: 'Квартиры на сутки',
    intro: 'Посуточная аренда квартир от хозяев: фото, цена за сутки и контакты.',
    faq: [
      ['Сколько стоит квартира на сутки?', 'В Минске однокомнатная квартира на сутки стоит примерно 80-150 BYN, в областных городах дешевле.'],
      ['Можно ли заселиться на несколько часов?', 'Многие хозяева сдают посуточно и на несколько часов - уточните при звонке.'],
      ['Нужен ли залог?', 'Обычно залог не берут, но некоторые хозяева просят предоплату - условия указаны в объявлении.'],
    ],
  },
  {
    dir: 'long-term',
    kind: 0,
    match: (item) => item.deal_type === 'rent_long',
    title: `Долгосрочная аренда квартир в Беларуси | ${SITE_NAME}`,
    description:
      'Аренда квартир на длительный срок в городах Беларуси: фото, цена в месяц в BYN, район и телефон собственника.',
    heading: 'Долгосрочная аренда квартир',
    intro: 'Квартиры на длительный срок от собственников: фото, цена в месяц и контакты.',
    faq: [
      ['Сколько стоит аренда квартиры в месяц?', 'В Минске однокомнатная квартира стоит примерно от 300-400 BYN плюс коммунальные, в регионах дешевле.'],
      ['Что входит в цену?', 'Обычно указана плата за наём, коммунальные платежи оплачиваются отдельно - уточняйте у хозяина.'],
      ['Можно ли с животными?', 'Часть хозяев разрешает животных - напишите или позвоните и уточните условия.'],
    ],
  },
  {
    dir: 'houses',
    kind: 0,
    match: (item) => item.property_type === 'house',
    title: `Дома в Беларуси: продажа и аренда | ${SITE_NAME}`,
    description:
      'Дома, коттеджи и дачи в Беларуси: продажа, долгосрочная аренда и аренда на сутки. Фото, цены в BYN, адрес и телефон владельца.',
    heading: 'Дома в Беларуси',
    intro: 'Продажа и аренда домов, коттеджей и дач: фото, цены в BYN и контакты владельцев.',
    faq: [
      ['Что есть в разделе «Дома»?', 'Продажа, долгосрочная аренда и аренда на сутки. Отдельные разделы: «Продажа домов», «Долгосрочная аренда домов» и «Дома на сутки».'],
      ['Сколько стоит дом в Беларуси?', 'Цена зависит от площади, участка и удалённости от Минска: загородные дома дешевле в регионах, дороже - в пригороде столицы.'],
      ['Можно ли посмотреть дом перед покупкой?', 'Да, договоритесь с владельцем об осмотре - контакты указаны в карточке объявления.'],
    ],
  },
  {
    dir: 'houses/sale',
    kind: 0,
    match: (item) => item.property_type === 'house' && item.deal_type === 'sale',
    title: `Продажа домов в Беларуси | ${SITE_NAME}`,
    description:
      'Дома и коттеджи на продажу в городах Беларуси: фото, цена в BYN, площадь, участок и телефон продавца.',
    heading: 'Продажа домов',
    intro: 'Дома, коттеджи и дачи на продажу от собственников: фото, цена и контакты.',
    faq: [
      ['Сколько стоит дом под Минском?', 'Цена зависит от площади дома, размера участка и расстояния до МКАД - сравнивайте похожие объявления в своём районе.'],
      ['Можно ли купить дом без посредников?', 'Да, объявления с пометкой «Собственник» публикуют сами владельцы - с ними можно связаться напрямую.'],
      ['Какие документы проверить перед покупкой?', 'Запросите документы на дом и участок, проверьте обременения и осмотрите объект лично перед сделкой.'],
    ],
  },
  {
    dir: 'houses/long-term',
    kind: 0,
    match: (item) => item.property_type === 'house' && item.deal_type === 'rent_long',
    title: `Долгосрочная аренда домов в Беларуси | ${SITE_NAME}`,
    description:
      'Аренда домов и коттеджей на длительный срок в Беларуси: фото, цена в месяц в BYN, адрес и телефон собственника.',
    heading: 'Долгосрочная аренда домов',
    intro: 'Дома и коттеджи на длительный срок от собственников: фото, цена в месяц и контакты.',
    faq: [
      ['Сколько стоит аренда дома в месяц?', 'В пригороде Минска дома сдаются примерно от 1 000 BYN в месяц, в регионах дешевле - зависит от площади и участка.'],
      ['Что входит в цену?', 'Обычно указана плата за наём, коммунальные услуги оплачиваются отдельно - уточняйте у хозяина.'],
      ['Можно ли с животными?', 'Часть хозяев разрешает животных - напишите или позвоните и уточните условия.'],
    ],
  },
  {
    dir: 'houses/daily',
    kind: 0,
    match: (item) => item.property_type === 'house' && item.deal_type === 'rent_daily',
    title: `Дома на сутки в Беларуси | ${SITE_NAME}`,
    description:
      'Аренда домов и усадеб на сутки в Беларуси: фото, цена за сутки, адрес и телефон хозяина. Коттеджи, бани, агроусадьбы.',
    heading: 'Дома на сутки',
    intro: 'Коттеджи, усадьбы и дачи на сутки от хозяев: фото, цена и контакты.',
    faq: [
      ['Сколько стоит дом на сутки?', 'Усадьбы и коттеджи под Минском стоят примерно от 300 BYN за сутки, цена зависит от вместимости и удобств.'],
      ['Можно ли приехать большой компанией?', 'Да, в карточке указано число спальных мест - выбирайте дом под свою компанию.'],
      ['Есть ли баня?', 'Многие дома сдаются с баней - смотрите описание и фото в объявлении.'],
    ],
  },
  {
    dir: 'masters',
    kind: 1,
    only: 'repair',
    title: `Мастера по ремонту в Беларуси | ${SITE_NAME}`,
    description:
      'Проверенные мастера по ремонту в городах Беларуси: электрика, сантехника, отделка. Цены, отзывы и контакты.',
    heading: 'Мастера и ремонт в Беларуси',
    intro: 'Мастера по ремонту и отделке: электрика, сантехника, плитка, натяжные потолки.',
    faq: [
      ['Как найти мастера в своём городе?', 'Выберите город в шапке сайта - останутся только мастера, которые работают рядом.'],
      ['Сколько стоит вызов мастера?', 'Цена указана в объявлении: за час, за работу или за выезд. Точную стоимость мастер называет после уточнения задачи.'],
      ['Можно ли посмотреть примеры работ?', 'Да, у мастеров по ремонту есть блок «Примеры работ» с фотографиями и отзывами клиентов.'],
    ],
  },
  {
    dir: 'services',
    kind: 1,
    title: `Бытовые услуги в Беларуси | ${SITE_NAME}`,
    description:
      'Бытовые услуги в городах Беларуси: уборка, грузоперевозки, репетиторы и другое. Цены и контакты исполнителей.',
    heading: 'Бытовые услуги в Беларуси',
    intro: 'Локальные услуги от частных исполнителей и небольших компаний.',
    faq: [
      ['Какие услуги можно найти?', 'Уборка, грузоперевозки, репетиторы, красота, автосервис, праздники и другие бытовые задачи.'],
      ['Как договориться о цене?', 'Цена «от» указана в объявлении, итоговую стоимость исполнитель называет после уточнения объёма работ.'],
      ['Как связаться с исполнителем?', 'Позвоните или напишите сообщение прямо на сайте - ответ придёт в раздел «Сообщения».'],
    ],
  },
  {
    dir: 'services/vacancies',
    kind: 1,
    match: (item) => item.is_job === true,
    title: `Вакансии в Беларуси | ${SITE_NAME}`,
    description: 'Свежие вакансии в городах Беларуси: работа с зарплатой в BYN, график, требования и контакты работодателя.',
    heading: 'Вакансии в Беларуси',
    intro: 'Работа в городах Беларуси: вакансии магазинов, сервисов, производств и офисов с прямыми контактами.',
    faq: [
      ['Кто публикует вакансии?', 'Работодатели и кадровые службы: контакты есть в карточке, отклик напрямую без посредников.'],
      ['Как узнать зарплату?', 'Сумма указана в объявлении в BYN, уточняйте условия на собеседовании.'],
      ['Можно ли публиковать вакансии бесплатно?', 'Да, публикация вакансии бесплатная.'],
    ],
  },
  {
    dir: 'deals',
    kind: 2,
    title: `Скидки и акции в Беларуси | ${SITE_NAME}`,
    description:
      'Акции и скидки магазинов и сервисов в городах Беларуси: условия, сроки действия и контакты.',
    heading: 'Скидки и акции в Беларуси',
    intro: 'Действующие акции местных магазинов, кафе и сервисов.',
    faq: [
      ['Как воспользоваться акцией?', 'Покажите карточку акции на телефоне или назовите условия продавцу - подробности указаны в объявлении.'],
      ['Акции обновляются?', 'Да, новые предложения добавляются ежедневно, а просроченные снимаются автоматически.'],
      ['Можно ли добавить свою акцию?', 'Да, размещение бесплатное - нажмите «Разместить объявление» и выберите раздел «Акции».'],
    ],
  },
]

/** Разделы каталога: /apartments, /masters, /services, /deals - без них эти адреса отдавали 404. */
export async function prerenderSections(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  const cache = new Map()
  let total = 0

  for (const section of SECTIONS) {
    const kind = KINDS[section.kind]
    if (!cache.has(kind.table)) {
      cache.set(kind.table, await fetchListings(kind.table, kind.priceColumn))
    }
    const items = cache
      .get(kind.table)
      .filter((item) => (!section.only || item.section === section.only) && (!section.match || section.match(item)))
      .slice(0, 400)

    const list = items
      .map(
        (item) =>
          `<li><a href="${SITE_URL}${listingPath(kind.path, item)}">${escapeHtml(item.title)}</a> - ${escapeHtml(item.city)}</li>`,
      )
      .join('')
    const crumbs = [
      { name: 'Главная', path: '/' },
      { name: section.heading.replace(' в Беларуси', ''), path: `/${section.dir}` },
    ]
    const body = staticBody({
      heading: section.heading,
      intro: section.intro,
      items,
      // Пустой раздел не должен попадать в индекс: снимаем его из sitemap ниже.
      noindex: items.length === 0,
      // Разделы — точки входа в каталог: отдаём больше карточек, чтобы страницы
      // не оставались без входящих ссылок (вакансий, например, 217).
      itemsLimit: 400,
      kindPath: kind.path,
      crumbs,
      faq: section.faq ?? [],
    })
    const url = `${SITE_URL}/${section.dir}`

    let html = shell
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(section.title)}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
        `<meta name="description" content="${escapeHtml(section.description)}" />`,
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:title" content="${escapeHtml(section.title)}" />`,
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:description" content="${escapeHtml(section.description)}" />`,
      )
      .replace('<div id="root"></div>', `<div id="root">${body}</div>`)

    if (!items.length) {
      html = html.replace(
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
        '<meta name="robots" content="noindex, follow" />',
      )
    }

    const extra = [breadcrumbJsonLd(crumbs), section.faq?.length ? faqJsonLd(section.faq) : '']
      .filter(Boolean)
      .map((json) => `<script type="application/ld+json">${json}</script>`)
      .join('\n  ')
    await mkdir(`dist/${section.dir}`, { recursive: true })
    await writeFile(`dist/${section.dir}/index.html`, withStaticCss(setCanonical(html, url, extra)))
    total += 1
  }
  return total
}

/** Страница-каталог: все города Беларуси со ссылками на городские страницы. */
/**
 * Экраны приложения без своего текста (/new, кабинет) тоже должны отдавать 200:
 * GitHub Pages на неизвестный адрес отдаёт 404.html с кодом 404, и Google считает адрес битым.
 */
const APP_PAGES = [
  {
    path: '/new',
    heading: 'Подать объявление',
    title: `Подать объявление бесплатно - квартиры, дома, мастера, услуги | ${SITE_NAME}`,
    description:
      'Бесплатная подача объявления на Avizo BY: квартиры и дома от собственников, мастера, бытовые услуги и вакансии. Заполните форму за пару минут - объявление увидят жители вашего города.',
    intro:
      'Выберите раздел, укажите город, заголовок, описание, цену и добавьте фото. Публикация бесплатная, объявление появляется в ленте сразу после публикации.',
  },
  {
    path: '/profile',
    heading: 'Личный кабинет',
    title: `Личный кабинет | ${SITE_NAME}`,
    description: 'Вход в личный кабинет Avizo BY: свои объявления, избранное, сохранённые поиски и сообщения.',
    intro: 'Войдите по email, чтобы управлять объявлениями, избранным и перепиской с покупателями.',
    noindex: true,
  },
  {
    path: '/profile/bookmarks',
    heading: 'Избранное',
    title: `Избранное | ${SITE_NAME}`,
    description: 'Сохранённые объявления Avizo BY: квартиры, дома, мастера и услуги.',
    intro: 'Здесь собраны объявления, которые вы сохранили. Войдите, чтобы список был доступен на всех устройствах.',
    noindex: true,
  },
  {
    path: '/profile/messages',
    heading: 'Сообщения',
    title: `Сообщения | ${SITE_NAME}`,
    description: 'Переписка с продавцами и покупателями на Avizo BY.',
    intro: 'Здесь ваши диалоги по объявлениям. Войдите, чтобы продолжить переписку.',
    noindex: true,
  },
]

export async function prerenderAppRoutes(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  let pages = 0
  for (const page of APP_PAGES) {
    const crumbs = [
      { name: 'Главная', path: '/' },
      { name: page.heading, path: `${page.path}/` },
    ]
    const body = staticBody({ heading: page.heading, intro: page.intro, crumbs })
    let html = shell
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(page.title)}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
        `<meta name="description" content="${escapeHtml(page.description)}" />`,
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:title" content="${escapeHtml(page.title)}" />`,
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:description" content="${escapeHtml(page.description)}" />`,
      )
      .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
    if (page.noindex) {
      html = html.replace(
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/,
        '<meta name="robots" content="noindex, follow" />',
      )
    }
    await mkdir(`dist${page.path}`, { recursive: true })
    await writeFile(`dist${page.path}/index.html`, setCanonical(html, `${SITE_URL}${page.path}/`))
    pages += 1
  }
  return pages
}

export async function prerenderCitiesHub(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  const slugs = await loadCitySlugs()
  const stats = await fetchCityStats()
  const regions = await loadRegions()

  let liveCount = 0
  const listed = new Set()
  const sections = regions
    .map((region) => {
      const rows = region.cities.map((city) => ({
        city,
        slug: slugs.get(city),
        total: stats.get(city) ? cityTotalOf(stats.get(city)) : 0,
      }))
      const hasPage = (row) => row.slug && cityPageSlugs.has(row.slug)
      const live = rows.filter(hasPage).sort((a, b) => b.total - a.total)
      const empty = rows.filter((row) => !hasPage(row))
      if (!live.length) return ''
      liveCount += live.length
      for (const row of live) listed.add(row.slug)
      return `<section class="pr-region"><h2 class="pr-h2">${escapeHtml(region.label)}</h2><ul class="pr-links">${live
        .map(
          (row) =>
            `<li><a href="${SITE_URL}/city/${row.slug}/">${escapeHtml(row.city)} <span>${row.total}</span></a></li>`,
        )
        .join('')}</ul>${
        empty.length ? `<p class="pr-lead">Пока без объявлений: ${empty.map((row) => escapeHtml(row.city)).join(', ')}.</p>` : ''
      }</section>`
    })
    .filter(Boolean)
    .join('')

  // Города, которых нет в списке областей, иначе их страницы остаются без единой входящей ссылки.
  const cityBySlug = new Map([...slugs].map(([city, citySlug]) => [citySlug, city]))
  const rest = [...cityPageSlugs].filter((citySlug) => !listed.has(citySlug)).sort()
  const restHtml = rest.length
    ? `<section class="pr-region"><h2 class="pr-h2">Другие города</h2><ul class="pr-links">${rest
        .map((citySlug) => `<li><a href="${SITE_URL}/city/${citySlug}/">${escapeHtml(cityBySlug.get(citySlug) || citySlug)}</a></li>`)
        .join('')}</ul></section>`
    : ''
  liveCount += rest.length

  const crumbs = [
    { name: 'Главная', path: '/' },
    { name: 'Города', path: '/cities/' },
  ]
  const body = staticBody({
    heading: 'Города Беларуси',
    intro: `Объявления в ${liveCount} городах Беларуси: квартиры от собственников, мастера, бытовые услуги и вакансии. Выберите город, чтобы увидеть актуальные предложения с ценами и контактами.`,
    extra: sections + restHtml,
    crumbs,
  })

  const html = shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>Города Беларуси - квартиры, мастера, услуги | ${SITE_NAME}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
      `<meta name="description" content="${escapeHtml(
        `Города Беларуси: объявления в ${liveCount} городах. Квартиры от собственников, мастера, услуги и вакансии с ценами и контактами.`,
      )}" />`,
    )
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`)

  const extra = breadcrumbJsonLd(crumbs)
  await mkdir('dist/cities', { recursive: true })
  await writeFile(
    'dist/cities/index.html',
    withStaticCss(setCanonical(html, `${SITE_URL}/cities`, `<script type="application/ld+json">${extra}</script>`)),
  )
  return liveCount
}
