import { copyFile, writeFile } from 'node:fs/promises'

// GitHub Pages serves 404.html for unknown paths, so the SPA boots on deep links (/admin, /profile/...).
await copyFile('dist/index.html', 'dist/404.html')
await writeFile('dist/.nojekyll', '')

console.log('postbuild: dist/404.html and dist/.nojekyll created')
