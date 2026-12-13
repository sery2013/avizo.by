const SITE_URL = (process.env.SITE_URL || 'https://sery2013.github.io/citypulse-by').replace(/\/+$/, '')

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

async function fetchListings(table, priceColumn) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return []
  const columns = ['id', 'title', 'description', 'city', 'photos', 'created_at', 'is_active']
  if (priceColumn) columns.push(priceColumn)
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

export async function generateSitemap(writeFile) {
  const entries = TABS.map((tab) => ({
    loc: `${SITE_URL}${tab.path || '/'}`,
    priority: tab.priority,
    lastmod: new Date().toISOString().slice(0, 10),
  }))

  for (const kind of KINDS) {
    const items = await fetchListings(kind.table, kind.priceColumn)
    for (const item of items) {
      entries.push({
        loc: `${SITE_URL}/listing/${kind.path}/${item.id}/`,
        priority: '0.7',
        lastmod: (item.created_at || new Date().toISOString()).slice(0, 10),
      })
    }
    console.log(`seo: ${items.length} ${kind.table} in sitemap`)
  }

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

Sitemap: ${SITE_URL}/sitemap.xml
`
  await writeFile('dist/robots.txt', robots)
  return entries.length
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

  const title = 'Политика конфиденциальности | CityPulse BY'
  const description =
    'Какие данные собирает CityPulse BY, зачем они нужны, кому передаются, сколько хранятся и как отозвать согласие на обработку.'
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
    .replace('</head>', `  <link rel="canonical" href="${escapeHtml(url)}" />\n  </head>`)
    .replace(
      '<div id="root"></div>',
      `<div id="root"><div style="max-width:820px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif"><h1 style="font-size:22px">Политика конфиденциальности</h1>${blocks.join('')}</div></div>`,
    )

  await mkdir('dist/privacy', { recursive: true })
  await writeFile('dist/privacy/index.html', html)
  return true
}

export async function prerenderListings(readFile, writeFile, mkdir) {
  const shell = await readFile('dist/index.html', 'utf8')
  let total = 0
  for (const kind of KINDS) {
    const items = await fetchListings(kind.table, kind.priceColumn)
    for (const item of items) {
      const title = `${item.title} — ${item.city} | CityPulse BY`
      const description = (item.description || `${kind.label} в ${item.city}: ${item.title}. Контакты и фото на CityPulse BY.`)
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
        brand: { '@type': 'Brand', name: 'CityPulse BY' },
        offers: {
          '@type': 'Offer',
          price: item[kind.priceColumn] ?? 0,
          priceCurrency: 'BYN',
          availability: 'https://schema.org/InStock',
          url,
        },
      })

      let html = shell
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
        .replace('</head>', `  <link rel="canonical" href="${escapeHtml(url)}" />\n  <script type="application/ld+json">${jsonLd}</script>\n  </head>`)
        .replace(
          '<div id="root"></div>',
          `<div id="root"><div style="max-width:880px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif"><h1 style="font-size:22px">${escapeHtml(item.title)}</h1><p style="color:#475569">${escapeHtml(item.city)} · ${escapeHtml(kind.label)}</p><p style="line-height:1.6;color:#334155">${escapeHtml(description)}</p></div></div>`,
        )

      const dir = `dist/listing/${kind.path}/${item.id}`
      await mkdir(dir, { recursive: true })
      await writeFile(`${dir}/index.html`, html)
      total += 1
    }
  }
  return total
}
