import { readFile } from 'node:fs/promises'

const SITE = 'https://avizo.by'
// Ключ публичный по спецификации IndexNow: он же лежит файлом в корне сайта.
const KEY = '8183df67ec9fbf17c94e1665f70c74d3'
//
// Сайт отдаёт sitemap.xml как индекс из нескольких карт, IndexNow ждёт плоский список адресов.
async function childSitemaps(xml) {
  if (!/<sitemapindex/i.test(xml)) return []
  return [...xml.matchAll(/<sitemap>\s*<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim())
}

function urlDates(xml) {
  const entries = []
  for (const match of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)) {
    entries.push({ url: match[1].trim(), lastmod: (match[2] || '').trim() })
  }
  return entries
}

/** Снимок опубликованных карт сайта: адрес -> lastmod. Нужен, чтобы не слать неизменённые страницы. */
async function publishedLastmods() {
  const response = await fetch(`${SITE}/sitemap.xml`, { cache: 'no-store' }).catch(() => null)
  if (!response || !response.ok) return null
  const index = await response.text().catch(() => '')
  const children = await childSitemaps(index)
  const documents = []
  for (const loc of children) {
    const child = await fetch(loc, { cache: 'no-store' }).catch(() => null)
    if (child && child.ok) documents.push(await child.text().catch(() => ''))
  }
  if (!documents.length) documents.push(index)
  const map = new Map()
  for (const xml of documents) for (const entry of urlDates(xml)) map.set(entry.url, entry.lastmod)
  return map.size ? map : null
}

/** Сообщает Яндексу и Bing, что на сайте появились или обновились страницы. */
export async function submitIndexNow() {
  let index = ''
  try {
    index = await readFile('dist/sitemap.xml', 'utf8')
  } catch {
    return 0
  }

  let entries = urlDates(index)
  if (!entries.length) {
    for (const loc of await childSitemaps(index)) {
      const file = loc.replace(`${SITE}/`, '')
      try {
        entries = entries.concat(urlDates(await readFile(`dist/${file}`, 'utf8')))
      } catch {
        continue
      }
    }
  }
  if (!entries.length) return 0

  const published = await publishedLastmods()
  const changed = published
    ? entries.filter((entry) => published.get(entry.url) !== entry.lastmod).map((entry) => entry.url)
    : entries.map((entry) => entry.url)
  if (!changed.length) {
    console.log('indexnow: новых и обновлённых страниц нет')
    return 0
  }

  const urls = changed.slice(0, 10000)
  const payload = JSON.stringify({
    host: new URL(SITE).host,
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList: urls,
  })

  // Яндекс принимает заявку сразу, общий шлюз IndexNow (Bing, Seznam) отвечает по-разному.
  for (const endpoint of ['https://yandex.com/indexnow', 'https://api.indexnow.org/indexnow']) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: payload,
    }).catch(() => null)
    const status = response ? response.status : 0
    const body = response && status >= 300 ? (await response.text().catch(() => '')).slice(0, 120) : ''
    console.log(
      `indexnow: ${new URL(endpoint).host} ${urls.length} ссылок, ответ ${status || 'нет связи'}${body ? ` ${body}` : ''}`,
    )
  }
  return urls.length
}
