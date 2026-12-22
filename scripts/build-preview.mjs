// Демо-копия сайта для /preview/: собирается вторым проходом vite с base=/preview/
// и кладётся внутрь dist. Пока в репозитории нет файла preview.on, шаг пропускается.
import { existsSync, rmSync, cpSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

if (!existsSync('preview.on')) process.exit(0)

console.log('preview: собираю демо-копию для /preview/')
execFileSync('npx', ['vite', 'build', '--base=/preview/', '--outDir', 'dist-preview', '--emptyOutDir'], {
  stdio: 'inherit',
})

rmSync('dist/preview', { recursive: true, force: true })
cpSync('dist-preview', 'dist/preview', { recursive: true })
rmSync('dist-preview', { recursive: true, force: true })
writeFileSync('dist/preview/robots.txt', 'User-agent: *\nDisallow: /\n')

// GitHub Pages отдаёт корневой 404.html на любой неизвестный адрес, включая /preview/*.
// Запоминаем путь и уходим на вход демо-копии: main.tsx восстановит адрес.
const notFound = 'dist/404.html'
const html = readFileSync(notFound, 'utf8')
const patch =
  '<script>if(location.pathname.indexOf("/preview/")===0){try{sessionStorage.setItem("preview-path",location.pathname.slice(8)+location.search+location.hash)}catch(e){}location.replace("/preview/")}</script>'
if (!html.includes('preview-path')) writeFileSync(notFound, html.replace('</head>', `${patch}</head>`))
console.log('preview: готово, dist/preview')
