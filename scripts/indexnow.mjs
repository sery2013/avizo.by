const SITE = process.env.SITE_URL?.replace(/\/$/, '') || 'https://avizo.by'
const KEY = process.env.INDEXNOW_KEY

if (!KEY) {
  console.log('indexnow: ключ не задан, пропускаю')
  process.exit(0)
}

const sitemap = await fetch(`${SITE}/sitemap.xml`, { headers: { 'cache-control': 'no-cache' } })
  .then((response) => response.text())
  .catch(() => '')

const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim())
if (!urls.length) {
  console.log('indexnow: в карте сайта нет ссылок, пропускаю')
  process.exit(0)
}

const host = new URL(SITE).host
const batch = urls.slice(0, 10000)

const response = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({
    host,
    key: KEY,
    keyLocation: `${SITE}/${KEY}.txt`,
    urlList: batch,
  }),
})

console.log(`indexnow: отправлено ${batch.length} ссылок, ответ ${response.status}`)
