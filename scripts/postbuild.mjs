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

// /demo — страница макетов: отдаём её как настоящий адрес (200) и закрываем от индексации.
const shell = await readFile('dist/index.html', 'utf8')
await mkdir('dist/demo', { recursive: true })
await writeFile(
  'dist/demo/index.html',
  shell
    .replace(/<title>[\s\S]*?<\/title>/, '<title>Макеты новых функций — Avizo BY</title>')
    .replace(/<meta\s+name="robots"[^>]*>/, '<meta name="robots" content="noindex,follow" />'),
)

// Демо-дизайны: настоящие адреса (200), но закрыты от индексации.
for (const [n, label] of [
  [1, 'тёплый'],
  [2, 'прохладный'],
  [3, 'зелёный'],
  [4, 'главная с компактными карточками'],
  [5, 'старая главная'],
]) {
  await mkdir(`dist/demo-${n}`, { recursive: true })
  await writeFile(
    `dist/demo-${n}/index.html`,
    shell
      .replace(/<title>[\s\S]*?<\/title>/, `<title>Демо-дизайн ${n} (${label}) — Avizo BY</title>`)
      .replace(/<meta\s+name="robots"[^>]*>/, '<meta name="robots" content="noindex,nofollow" />'),
  )
}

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
