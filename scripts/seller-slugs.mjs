// Собирает public/sellers.json: читаемые ссылки на профили продавцов (/seller/dmitriy-kovalev).
// Запускается перед сборкой; если сети нет, остаётся предыдущий файл.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'i', є: 'e', ґ: 'g',
}

export function slugify(value) {
  const latin = Array.from((value || '').toLowerCase())
    .map((char) => (char in TRANSLIT ? TRANSLIT[char] : char))
    .join('')
  return latin
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '')
}

function loadEnvFile() {
  const file = resolve('.env.local')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!match) continue
    const value = match[2].replace(/^["']|["']$/g, '')
    if (!process.env[match[1]]) process.env[match[1]] = value
  }
}

async function ownerIds(base, key) {
  const ids = new Set()
  for (const table of ['apartments', 'services', 'local_deals', 'master_works']) {
    let from = 0
    for (;;) {
      const response = await fetch(`${base}/rest/v1/${table}?select=owner_id&order=owner_id`, {
        headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
      })
      if (!response.ok) break
      const rows = await response.json()
      if (!Array.isArray(rows) || rows.length === 0) break
      for (const row of rows) if (row.owner_id) ids.add(row.owner_id)
      if (rows.length < 1000) break
      from += rows.length
    }
  }
  return [...ids].sort()
}

async function sellerName(base, key, id) {
  const response = await fetch(`${base}/rest/v1/rpc/seller_public_profile`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: id }),
  })
  if (!response.ok) return ''
  const data = await response.json()
  return typeof data?.name === 'string' ? data.name.trim() : ''
}

async function main() {
  loadEnvFile()
  const base = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  const target = resolve('public/sellers.json')
  if (!base || !key) {
    console.log('seller-slugs: нет ключей Supabase, файл не обновляю')
    return
  }

  const ids = await ownerIds(base, key)
  const byId = {}
  const bySlug = {}
  for (const id of ids) {
    const name = await sellerName(base, key, id)
    const baseSlug = slugify(name) || `seller-${id.slice(0, 8)}`
    let slug = baseSlug
    let suffix = 2
    while (bySlug[slug] && bySlug[slug] !== id) slug = `${baseSlug}-${suffix++}`
    byId[id] = slug
    bySlug[slug] = id
  }

  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, `${JSON.stringify({ byId, bySlug })}\n`)
  console.log(`seller-slugs: продавцов ${ids.length} → ${target}`)
}

await main().catch((error) => {
  console.log(`seller-slugs: пропускаю обновление (${error.message})`)
  process.exit(0)
})
