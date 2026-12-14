const SITE_URL = 'https://avizo.by'.replace(/\/+$/, '')

const KINDS = [
  { table: 'apartments', path: 'apartment', label: 'Квартира', priceColumn: 'price' },
  { table: 'services', path: 'service', label: 'Услуга', priceColumn: 'price_from' },
  { table: 'local_deals', path: 'deal', label: 'Акция', priceColumn: null },
]

const TABS = [
  { path: '', priority: '1.0' },
  { path: '/apartments', priority: '0.9' },
  { path: '/masters', priority: '0.8' },
  { path: '/services', priority: '0.8' },
  { path: '/deals', priority: '0.7' },
  { path: '/privacy', priority: '0.3' },
]

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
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

/** Предложный падеж: тот же алгоритм, что cityIn() в src/lib/constants.ts. */
function cityIn(city, overrides) {
  const override = overrides[city]
  if (override) return override
  if (/[иы]$/.test(city)) return `${city.slice(0, -1)}ах`
  if (/[ая]$/.test(city)) return `${city.slice(0, -1)}е`
  if (/[оеэую]$/.test(city)) return city
  if (/й$/.test(city)) return `${city.slice(0, -1)}м`
  if (/ь$/.test(city)) return `${city.slice(0, -1)}е`
  return `${city}е`
}

async function loadCityIn() {
  const { readFile } = await import('node:fs/promises')
  return JSON.parse(await readFile('src/data/city-in.json', 'utf8'))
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
    // no local env file — CI passes values directly
  }
}

await loadLocalEnv()

const SUPABASE_URL = process.env.VITE_SUPABASE_URL
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY

const FALLBACK_META = {
  name: 'Avizo BY',
  title: 'Avizo BY — квартиры, мастера, услуги и акции в городах Беларуси',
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

async function fetchListings(table, priceColumn) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return []
  const columns = ['id', 'title', 'description', 'city', 'photos', 'created_at', 'is_active']
  if (priceColumn) columns.push(priceColumn)
  if (table === 'services') columns.push('section')
  const url = `${SUPABASE_URL}/rest/v1/${table}?select=${columns.join(',')}&is_active=eq.true&order=created_at.desc&limit=2000`
  const response = await fetch(url, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  })
  if (!response.ok) {
    console.warn(`seo: ${table} -> ${response.status}`)
    return []
  }
  return response.json()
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
    .replace(/"@type": "WebSite",\s*"name": "[^"]*"/, `"@type": "WebSite", "name": "${SITE_META.name.replace(/"/g, '\\"')}"`)
  await writeFile('dist/index.html', patched)
  return SITE_META.name
}

export async function generateSitemap(writeFile) {
  const entries = TABS.map((tab) => ({
    loc: `${SITE_URL}${tab.path || '/'}`,
    priority: tab.priority,
    lastmod: new Date().toISOString().slice(0, 10),
  }))

  const byCity = new Map()
  for (const kind of KINDS) {
    const items = await fetchListings(kind.table, kind.priceColumn)
    for (const item of items) {
      entries.push({
        loc: `${SITE_URL}/listing/${kind.path}/${item.id}/`,
        priority: '0.7',
        lastmod: (item.created_at || new Date().toISOString()).slice(0, 10),
      })
      const bucket = byCity.get(item.city) ?? { apartment: 0, master: 0, service: 0, deal: 0 }
      const key = kind.path === 'service' ? (item.section === 'repair' ? 'master' : 'service') : kind.path
      bucket[key] = (bucket[key] ?? 0) + 1
      byCity.set(item.city, bucket)
    }
    console.log(`seo: ${items.length} ${kind.table} in sitemap`)
  }

  const slugs = await loadCitySlugs()
  let cityPages = 0
  for (const [city, bucket] of byCity) {
    const slug = slugs.get(city)
    if (!slug) continue
    entries.push({ loc: `${SITE_URL}/city/${slug}`, priority: '0.9', lastmod: new Date().toISOString().slice(0, 10) })
    cityPages += 1
    for (const [tab, key] of [['masters', 'master'], ['services', 'service'], ['deals', 'deal']]) {
      if (!bucket[key]) continue
      entries.push({
        loc: `${SITE_URL}/city/${slug}/${tab}`,
        priority: '0.8',
        lastmod: new Date().toISOString().slice(0, 10),
      })
      cityPages += 1
    }
  }
  console.log(`seo: ${cityPages} city pages in sitemap`)

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <priority>${entry.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`
  await writeFile('dist/sitemap.xml', xml)

  const robots = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /profile
Disallow: /edit
Disallow: /new
Disallow: /auth
Disallow: /demo

Sitemap: ${SITE_URL}/sitemap.xml
`
  await writeFile('dist/robots.txt', robots)
  return entries.length
}

const CITY_SECTIONS = [
  { key: 'apartments', tab: '', title: 'Квартиры', heading: (where) => `Квартиры в ${where}`, path: 'apartment' },
  { key: 'masters', tab: 'masters', title: 'Мастера', heading: (where) => `Мастера и ремонт в ${where}`, path: 'service' },
  { key: 'services', tab: 'services', title: 'Услуги', heading: (where) => `Бытовые услуги в ${where}`, path: 'service' },
  { key: 'deals', tab: 'deals', title: 'Акции', heading: (where) => `Скидки и акции в ${where}`, path: 'deal' },
]

/** Заменяет canonical и og:url шаблона, чтобы в странице остался ровно один адрес. */
function setCanonical(html, url, extra = '') {
  const head = `  <link rel="canonical" href="${escapeHtml(url)}" />
  <meta property="og:url" content="${escapeHtml(url)}" />${extra ? `\n  ${extra}` : ''}
  </head>`
  return html
    .replace(/\s*<link rel="canonical"[^>]*>/g, '')
    .replace(/\s*<meta\s+property="og:url"[^>]*>/g, '')
    .replace('</head>', head)
}

function renderCityPage(shell, { title, description, url, heading, intro, items, kindPath }) {
  const list = items
    .slice(0, 24)
    .map((item) => {
      const price = item.price ?? item.price_from
      const priceLabel = price ? `${Math.round(price)} BYN` : ''
      return `<li><a href="${SITE_URL}/listing/${kindPath}/${item.id}/">${escapeHtml(item.title)}</a>${priceLabel ? ` — ${priceLabel}` : ''}</li>`
    })
    .join('')
  const body = `<div style="max-width:820px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif">
<h1 style="font-size:24px">${escapeHtml(heading)}</h1>
<p>${escapeHtml(intro)}</p>
<ul>${list}</ul>
</div>`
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
  return setCanonical(html, url)
}

/** Городские страницы: /city/grodno, /city/grodno/masters и т. д. */
export async function prerenderCities(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  const slugs = await loadCitySlugs()
  const overrides = await loadCityIn()

  const buckets = new Map()
  const put = (city, key, item) => {
    const bucket = buckets.get(city) ?? { apartments: [], masters: [], services: [], deals: [] }
    bucket[key].push(item)
    buckets.set(city, bucket)
  }

  for (const item of await fetchListings('apartments', 'price')) put(item.city, 'apartments', item)
  for (const item of await fetchListings('services', 'price_from')) {
    put(item.city, item.section === 'repair' ? 'masters' : 'services', item)
  }
  for (const item of await fetchListings('local_deals', null)) put(item.city, 'deals', item)

  let pages = 0
  for (const [city, bucket] of buckets) {
    const slug = slugs.get(city)
    if (!slug) continue
    const where = cityIn(city, overrides)

    const baseItems = bucket.apartments.length
      ? []
      : [...bucket.masters, ...bucket.services, ...bucket.deals]
    if (baseItems.length) {
      const heading = `Объявления в ${where}`
      const html = renderCityPage(shell, {
        title: `${heading} — квартиры, мастера и услуги | ${SITE_NAME}`,
        description: `Все объявления в ${where}: ${baseItems.length} актуальных предложений с фото, ценами и контактами. Квартиры от собственников, мастера и услуги рядом.`,
        url: `${SITE_URL}/city/${slug}`,
        heading,
        intro: `${baseItems.length} объявлений в ${where}. Цены в белорусских рублях, контакты продавцов без посредников.`,
        items: baseItems,
        kindPath: bucket.apartments.length ? 'apartment' : bucket.masters.length ? 'service' : 'service',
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
      const title = `${heading} — объявления с фото и ценами | ${SITE_NAME}`
      const description = `${section.title} в ${where}: ${items.length} актуальных объявлений с фото, ценами и контактами. Обновляется автоматически.`
      const html = renderCityPage(shell, {
        title,
        description,
        url,
        heading,
        intro: `${items.length} объявлений в ${where}. Цены в белорусских рублях, контакты продавцов без посредников.`,
        items,
        kindPath: section.path,
      })
      await mkdir(`dist/city/${slug}${suffix}`, { recursive: true })
      await writeFile(`dist/city/${slug}${suffix}/index.html`, html)
      pages += 1
    }
  }
  return pages
}

export async function prerenderPrivacy(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  const fallback = await readFile('src/lib/privacy-policy.md', 'utf8')

  let text = fallback
  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/site_settings?select=privacy_body&id=eq.main`,
        { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } },
      )
      if (response.ok) {
        const [row] = await response.json()
        if (row?.privacy_body?.trim()) text = row.privacy_body
      }
    } catch (error) {
      console.warn(`seo: privacy settings -> ${error.message}`)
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
    if (line.startsWith('- ') || line.startsWith('— ')) {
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

  const title = `Политика конфиденциальности | ${SITE_NAME}`
  const description =
    `Какие данные собирает ${SITE_NAME}, зачем они нужны, кому передаются, сколько хранятся и как отозвать согласие на обработку.`
  const url = `${SITE_URL}/privacy`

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
      `<div id="root"><div style="max-width:820px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif"><h1 style="font-size:22px">Политика конфиденциальности</h1>${blocks.join('')}</div></div>`,
    )
  await mkdir('dist/privacy', { recursive: true })
  await writeFile('dist/privacy/index.html', setCanonical(html, url))
  return true
}

export async function prerenderListings(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  let total = 0
  for (const kind of KINDS) {
    const items = await fetchListings(kind.table, kind.priceColumn)
    for (const item of items) {
      const title = `${item.title} — ${item.city} | ${SITE_NAME}`
      const description = (item.description || `${kind.label} в ${item.city}: ${item.title}. Контакты и фото на ${SITE_NAME}.`)
        .replace(/\s+/g, ' ')
        .slice(0, 300)
      const url = `${SITE_URL}/listing/${kind.path}/${item.id}/`
      const image = Array.isArray(item.photos) && item.photos.length ? item.photos[0] : `${SITE_URL}/icons/og-image.png`

      const jsonLd = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: item.title,
        description,
        image: [image],
        url,
        brand: { '@type': 'Brand', name: SITE_NAME },
        offers: {
          '@type': 'Offer',
          price: item[kind.priceColumn] ?? 0,
          priceCurrency: 'BYN',
          availability: 'https://schema.org/InStock',
          url,
        },
      })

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
          `<div id="root"><div style="max-width:880px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif"><h1 style="font-size:22px">${escapeHtml(item.title)}</h1><p style="color:#475569">${escapeHtml(item.city)} · ${escapeHtml(kind.label)}</p><p style="line-height:1.6;color:#334155">${escapeHtml(description)}</p></div></div>`,
        )

      const dir = `dist/listing/${kind.path}/${item.id}`
      await mkdir(dir, { recursive: true })
      await writeFile(
        `${dir}/index.html`,
        setCanonical(html, url, `<script type="application/ld+json">${jsonLd}</script>`),
      )
      total += 1
    }
  }
  return total
}

const SECTIONS = [
  {
    dir: 'apartments',
    kind: 0,
    title: `Квартиры от собственников в Беларуси | ${SITE_NAME}`,
    description:
      'Аренда квартир от собственников в городах Беларуси: фото, цена в BYN, район и телефон владельца. Без посредников и комиссии.',
    heading: 'Квартиры в Беларуси',
    intro: 'Долгосрочная аренда квартир от собственников: фото, цена в месяц, район и контакты.',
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
  },
  {
    dir: 'services',
    kind: 1,
    title: `Бытовые услуги в Беларуси | ${SITE_NAME}`,
    description:
      'Бытовые услуги в городах Беларуси: уборка, грузоперевозки, репетиторы и другое. Цены и контакты исполнителей.',
    heading: 'Бытовые услуги в Беларуси',
    intro: 'Локальные услуги от частных исполнителей и небольших компаний.',
  },
  {
    dir: 'deals',
    kind: 2,
    title: `Скидки и акции в Беларуси | ${SITE_NAME}`,
    description:
      'Акции и скидки магазинов и сервисов в городах Беларуси: условия, сроки действия и контакты.',
    heading: 'Скидки и акции в Беларуси',
    intro: 'Действующие акции местных магазинов, кафе и сервисов.',
  },
]

/** Разделы каталога: /apartments, /masters, /services, /deals — без них эти адреса отдавали 404. */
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
      .filter((item) => !section.only || item.section === section.only)
      .slice(0, 24)

    const list = items
      .map(
        (item) =>
          `<li><a href="${SITE_URL}/listing/${kind.path}/${item.id}/">${escapeHtml(item.title)}</a> — ${escapeHtml(item.city)}</li>`,
      )
      .join('')
    const body = `<div style="max-width:820px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif">
<h1 style="font-size:24px">${escapeHtml(section.heading)}</h1>
<p>${escapeHtml(section.intro)}</p>
<ul>${list}</ul>
</div>`
    const url = `${SITE_URL}/${section.dir}`

    const html = shell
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

    await mkdir(`dist/${section.dir}`, { recursive: true })
    await writeFile(`dist/${section.dir}/index.html`, setCanonical(html, url))
    total += 1
  }
  return total
}
