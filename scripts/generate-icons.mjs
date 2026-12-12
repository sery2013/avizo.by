import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const OUT = 'public/icons'
await mkdir(OUT, { recursive: true })

const gradient = `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3b82f6"/>
      <stop offset="0.55" stop-color="#2563eb"/>
      <stop offset="1" stop-color="#1d4ed8"/>
    </linearGradient>
    <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>`

const mark = `
  <path d="M104 330 L196 208 L272 292 L344 208 L408 318" fill="none" stroke="#ffffff" stroke-width="36"
        stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="256" cy="132" r="38" fill="#ffffff"/>
  <circle cx="256" cy="132" r="16" fill="#2563eb"/>`

function iconSvg(size, padding = 0) {
  const inner = 512 - padding * 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
    ${gradient}
    <rect width="512" height="512" rx="${padding ? 0 : 116}" fill="url(#g)"/>
    <rect width="512" height="512" rx="${padding ? 0 : 116}" fill="url(#glow)"/>
    <g transform="translate(${padding} ${padding}) scale(${inner / 512})">${mark}</g>
  </svg>`
}

const svg = iconSvg(512)
await writeFile(`${OUT}/icon.svg`, svg)

const targets = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'apple-touch-icon.png', size: 180 },
]

for (const target of targets) {
  await sharp(Buffer.from(iconSvg(target.size))).png().toFile(`${OUT}/${target.file}`)
}

// Maskable icon: full-bleed background, mark kept inside the 80% safe zone.
await sharp(Buffer.from(iconSvg(512, 96))).png().toFile(`${OUT}/icon-maskable-512.png`)

const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  ${gradient}
  <rect width="1200" height="630" fill="#f8fafc"/>
  <rect x="0" y="0" width="1200" height="630" fill="url(#g)" opacity="0.07"/>
  <circle cx="1040" cy="90" r="220" fill="#2563eb" opacity="0.08"/>
  <circle cx="110" cy="590" r="180" fill="#f59e0b" opacity="0.10"/>
  <g transform="translate(84 208)">
    <rect width="132" height="132" rx="34" fill="url(#g)"/>
    <g transform="translate(0 0) scale(${132 / 512})">${mark}</g>
  </g>
  <text x="250" y="300" font-family="DejaVu Sans, Arial, sans-serif" font-size="72" font-weight="bold" fill="#0f172a">
    CityPulse <tspan fill="#2563eb">BY</tspan>
  </text>
  <text x="252" y="356" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" fill="#64748b">
    Квартиры · Мастера · Услуги · Акции
  </text>
  <text x="252" y="408" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" fill="#94a3b8">
    Городской сервис объявлений Беларуси
  </text>
</svg>`

await sharp(Buffer.from(ogSvg)).png().toFile(`${OUT}/og-image.png`)

console.log('icons generated:', targets.map((t) => t.file).join(', '), 'icon-maskable-512.png, og-image.png')
