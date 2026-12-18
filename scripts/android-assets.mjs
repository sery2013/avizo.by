// Иконки и заставка Android из логотипа сайта.
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'

const RES = 'android/app/src/main/res'
const ICON = 'public/icons/icon-512.png'
const BLUE = '#0044ff'

const markSvg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <g transform="translate(256 256) scale(0.62) translate(-256 -256)">
    <path d="M104 330 L196 208 L272 292 L344 208 L408 318" fill="none" stroke="#ffffff" stroke-width="36" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="256" cy="132" r="38" fill="#ffffff"/>
    <circle cx="256" cy="132" r="16" fill="${BLUE}"/>
  </g>
</svg>`

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
const SPLASH = {
  'drawable': [[480, 320]],
  'drawable-land-mdpi': [[480, 320]],
  'drawable-land-hdpi': [[800, 480]],
  'drawable-land-xhdpi': [[1280, 720]],
  'drawable-land-xxhdpi': [[1600, 960]],
  'drawable-land-xxxhdpi': [[1920, 1280]],
  'drawable-port-mdpi': [[320, 480]],
  'drawable-port-hdpi': [[480, 800]],
  'drawable-port-xhdpi': [[720, 1280]],
  'drawable-port-xxhdpi': [[960, 1600]],
  'drawable-port-xxxhdpi': [[1280, 1920]],
}

async function out(path, buffer) {
  await mkdir(dirname(path), { recursive: true })
  await sharp(buffer).toFile(path)
}

for (const [density, scale] of Object.entries(DENSITIES)) {
  const dir = `${RES}/mipmap-${density}`
  const legacy = Math.round(48 * scale)
  const foreground = Math.round(108 * scale)

  await out(`${dir}/ic_launcher.png`, await sharp(ICON).resize(legacy, legacy).png().toBuffer())

  const mask = Buffer.from(
    `<svg width="${legacy}" height="${legacy}"><circle cx="${legacy / 2}" cy="${legacy / 2}" r="${legacy / 2}" fill="#fff"/></svg>`,
  )
  await out(
    `${dir}/ic_launcher_round.png`,
    await sharp(ICON)
      .resize(legacy, legacy)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer(),
  )

  await out(`${dir}/ic_launcher_foreground.png`, await sharp(Buffer.from(markSvg(foreground))).png().toBuffer())
}

for (const [dir, sizes] of Object.entries(SPLASH)) {
  for (const [width, height] of sizes) {
    const logo = Math.round(Math.min(width, height) * 0.28)
    const icon = await sharp(ICON).resize(logo, logo).png().toBuffer()
    await out(
      `${RES}/${dir}/splash.png`,
      await sharp({ create: { width, height, channels: 4, background: BLUE } })
        .composite([{ input: icon, gravity: 'center' }])
        .png()
        .toBuffer(),
    )
  }
}

console.log('android-assets: иконки и заставки обновлены')
