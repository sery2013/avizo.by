import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import {
  applyHomeMeta,
  generateSitemap,
  prerenderCities,
  prerenderFilterPages,
  prerenderListings,
  prerenderPrivacy,
  prerenderSections,
} from './seo.mjs'

const siteName = await applyHomeMeta(readFile, writeFile)

const shell = await readFile('dist/index.html', 'utf8')

// Старая главная: настоящий адрес (200), но закрыта от индексации.
await mkdir('dist/demo-5', { recursive: true })
await writeFile(
  'dist/demo-5/index.html',
  shell
    .replace(/<title>[\s\S]*?<\/title>/, '<title>Старая главная — Avizo BY</title>')
    .replace(/<meta\s+name="robots"[^>]*>/, '<meta name="robots" content="noindex,nofollow" />'),
)

// GitHub Pages serves 404.html for unknown paths, so the SPA boots on deep links (/admin, /profile/...).
await copyFile('dist/index.html', 'dist/404.html')
await writeFile('dist/.nojekyll', '')

// A fresh cache name per deploy makes the service worker drop stale shells and assets.
const swPath = 'dist/sw.js'
const sw = await readFile(swPath, 'utf8')
const buildId = Date.now().toString(36)
const patched = sw.replace(/const VERSION = '[^']*'/, `const VERSION = 'avizo-${buildId}'`)
if (patched !== sw) await writeFile(swPath, patched)

const urls = await generateSitemap(writeFile)
const prerendered = await prerenderListings(readFile, writeFile, mkdir)
await prerenderPrivacy(readFile, writeFile, mkdir)
const cityPages = await prerenderCities(readFile, writeFile, mkdir)
const sections = await prerenderSections(readFile, writeFile, mkdir)
const filterPages = await prerenderFilterPages(readFile, writeFile, mkdir)

console.log(`postbuild: 404.html, .nojekyll, sw cache avizo-${buildId}, site "${siteName}"`)
console.log(
  `postbuild: sitemap ${urls} urls, prerendered ${prerendered} listings + ${cityPages} city pages + ${filterPages} filter pages + ${sections} sections + /privacy`,
)
