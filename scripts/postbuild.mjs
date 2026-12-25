import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { submitIndexNow } from './indexnow.mjs'
import {
  applyHomeMeta,
  generateSitemap,
  normalizeInternalLinks,
  prerenderAppRoutes,
  prerenderCities,
  prerenderCitiesHub,
  prerenderArchivedListings,
  prerenderFilterPages,
  prerenderHome,
  prerenderListings,
  prerenderPrivacy,
  prerenderTerms,
  prerenderSections,
  pruneSitemap,
} from './seo.mjs'

const siteName = await applyHomeMeta(readFile, writeFile)

// GitHub Pages serves 404.html for unknown paths, so the SPA boots on deep links (/admin, /profile/...).
await copyFile('dist/index.html', 'dist/404.html')
// manifest.json - та же копия манифеста, её проверяют магазины приложений.
await copyFile('dist/manifest.webmanifest', 'dist/manifest.json')
await writeFile('dist/.nojekyll', '')

// A fresh cache name per deploy makes the service worker drop stale shells and assets.
const swPath = 'dist/sw.js'
const sw = await readFile(swPath, 'utf8')
const buildId = Date.now().toString(36)
const patched = sw.replace(/const VERSION = '[^']*'/, `const VERSION = 'avizo-${buildId}'`)
if (patched !== sw) await writeFile(swPath, patched)

const urls = await generateSitemap(writeFile)
const prerendered = await prerenderListings(readFile, writeFile, mkdir)
const archived = await prerenderArchivedListings(readFile, writeFile, mkdir)
await prerenderPrivacy(readFile, writeFile, mkdir)
await prerenderTerms(readFile, writeFile, mkdir)
// Страницы-фильтры идут раньше городов: страница города ссылается на свои подстраницы.
const filterPages = await prerenderFilterPages(readFile, writeFile, mkdir)
const cityPages = await prerenderCities(readFile, writeFile, mkdir)
const hubCities = await prerenderCitiesHub(readFile, writeFile, mkdir)
const appPages = await prerenderAppRoutes(readFile, writeFile, mkdir)
const sections = await prerenderSections(readFile, writeFile, mkdir)
// Главная пререндерится последней: остальные страницы берут из index.html пустой каркас.
const homeItems = await prerenderHome(readFile, writeFile)

// Карта сайта собирается раньше пререндера: выкидываем то, что закрыто или не создалось.
const sitemap = await pruneSitemap(readFile, writeFile)
const links = await normalizeInternalLinks({ readdir, readFile, writeFile })

// Отправляем карту сайта в IndexNow: Яндекс и Bing быстрее замечают новые объявления.
if (process.env.CI) await submitIndexNow().catch(() => undefined)

console.log(`postbuild: 404.html, .nojekyll, sw cache avizo-${buildId}, site "${siteName}"`)
console.log(
  `postbuild: sitemap ${sitemap.kept} urls (собрано ${urls}), prerendered ${prerendered} listings + ${archived} archived + ${cityPages} city pages + ${filterPages} filter pages + ${sections} sections + home ${homeItems} items + /privacy, /terms, cities hub ${hubCities} + app pages ${appPages} + links normalized ${links.changed}/${links.files}`,
)
