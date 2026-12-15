import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { submitIndexNow } from './indexnow.mjs'
import {
  applyHomeMeta,
  generateSitemap,
  prerenderCities,
  prerenderCitiesHub,
  prerenderArchivedListings,
  prerenderFilterPages,
  prerenderListings,
  prerenderPrivacy,
  prerenderSections,
} from './seo.mjs'

const siteName = await applyHomeMeta(readFile, writeFile)

// GitHub Pages serves 404.html for unknown paths, so the SPA boots on deep links (/admin, /profile/...).
await copyFile('dist/index.html', 'dist/404.html')
await writeFile('dist/.nojekyll', '')

// Демо-страницы открываются по прямой ссылке, поэтому кладём для них оболочку SPA.
await mkdir('dist/demo/seller', { recursive: true })
await copyFile('dist/index.html', 'dist/demo/seller/index.html')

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
const cityPages = await prerenderCities(readFile, writeFile, mkdir)
const hubCities = await prerenderCitiesHub(readFile, writeFile, mkdir)
const sections = await prerenderSections(readFile, writeFile, mkdir)
const filterPages = await prerenderFilterPages(readFile, writeFile, mkdir)

// Отправляем карту сайта в IndexNow: Яндекс и Bing быстрее замечают новые объявления.
if (process.env.CI) await submitIndexNow().catch(() => undefined)

console.log(`postbuild: 404.html, .nojekyll, sw cache avizo-${buildId}, site "${siteName}"`)
console.log(
  `postbuild: sitemap ${urls} urls, prerendered ${prerendered} listings + ${archived} archived + ${cityPages} city pages + ${filterPages} filter pages + ${sections} sections + /privacy, cities hub ${hubCities}`,
)
