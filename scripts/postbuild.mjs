import { copyFile, readFile, writeFile } from 'node:fs/promises'

// GitHub Pages serves 404.html for unknown paths, so the SPA boots on deep links (/admin, /profile/...).
await copyFile('dist/index.html', 'dist/404.html')
await writeFile('dist/.nojekyll', '')

// A fresh cache name per deploy makes the service worker drop stale shells and assets.
const swPath = 'dist/sw.js'
const sw = await readFile(swPath, 'utf8')
const buildId = Date.now().toString(36)
const patched = sw.replace(/const VERSION = '[^']*'/, `const VERSION = 'citypulse-${buildId}'`)
if (patched !== sw) await writeFile(swPath, patched)

console.log(`postbuild: 404.html, .nojekyll, sw cache citypulse-${buildId}`)
