import { readFile } from 'node:fs/promises'

const SITE = 'https://avizo.by'
// Ключ публичный по спецификации IndexNow: он же лежит файлом в корне сайта.
const KEY = '8183df67ec9fbf17c94e1665f70c74d3'

/** Сообщает Яндексу и Bing, что на сайте появились новые страницы. */
export async function submitIndexNow() {
  let sitemap = ''
  try {
    sitemap = await readFile('dist/sitemap.xml', 'utf8')
  } catch {
    return 0
  }

  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim()).slice(0, 10000)
  if (!urls.length) return 0

  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: new URL(SITE).host,
      key: KEY,
      keyLocation: `${SITE}/${KEY}.txt`,
      urlList: urls,
    }),
  }).catch(() => null)

  const status = response ? response.status : 0
  const body = response && status >= 300 ? (await response.text().catch(() => '')).slice(0, 200) : ''
  console.log(`indexnow: ${urls.length} ссылок, ответ ${status || 'нет связи'}${body ? ` ${body}` : ''}`)
  return urls.length
}
