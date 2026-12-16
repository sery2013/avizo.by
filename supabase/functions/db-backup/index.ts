// Ежедневная выгрузка базы в приватный репозиторий GitHub. Храним 2 последние копии.
const TABLES = [
  'apartments', 'services', 'local_deals', 'profiles', 'bookmarks', 'saved_searches',
  'messages', 'reviews', 'reports', 'ads', 'master_works', 'price_history',
  'analytics_events', 'indexing_queue', 'phone_verifications', 'telegram_link_tokens',
  'telegram_bot_state', 'site_settings', 'integration_settings', 'app_settings',
  'admin_sessions', 'admin_trusted_ips', 'admin_login_codes',
]

const PAGE = 1000
const KEEP = 2
const GITHUB = 'https://api.github.com'

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const REPO = 'sery2013/avizo-backups'

interface BackupConfig {
  github_token: string | null
  cron_secret: string | null
}

let config: BackupConfig | null = null

async function loadConfig(): Promise<BackupConfig> {
  if (config) return config
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/backup_config`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  })
  if (!response.ok) throw new Error(`config: ${response.status}`)
  config = (await response.json()) as BackupConfig
  return config
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

async function dumpTable(table: string) {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*`, {
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        Range: `${from}-${from + PAGE - 1}`,
        'Range-Unit': 'items',
      },
    })
    if (!response.ok) throw new Error(`${table}: ${response.status} ${(await response.text()).slice(0, 120)}`)
    const page = (await response.json()) as unknown[]
    rows.push(...page)
    if (page.length < PAGE) break
  }
  return rows
}

async function gzipBase64(text: string) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return { base64: btoa(binary), size: bytes.length }
}

function ghHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'avizo-backup',
  }
}

async function listBackups(token: string) {
  const response = await fetch(`${GITHUB}/repos/${REPO}/contents/db?ref=main`, { headers: ghHeaders(token) })
  if (response.status === 404) return []
  if (!response.ok) throw new Error(`github list: ${response.status}`)
  const files = (await response.json()) as Array<{ name: string; sha: string }>
  return files.filter((file) => /^avizo-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(file.name))
}

Deno.serve(async (request) => {
  const started = Date.now()
  try {
    const { github_token, cron_secret } = await loadConfig()
    if (!cron_secret || request.headers.get('x-backup-secret') !== cron_secret) {
      return json({ error: 'forbidden' }, 403)
    }
    if (!github_token) return json({ error: 'no_token' }, 500)

    const dump: Record<string, unknown> = {
      generated_at: new Date().toISOString(),
      tables: {},
    }
    let rows = 0
    for (const table of TABLES) {
      const data = await dumpTable(table)
      ;(dump.tables as Record<string, unknown>)[table] = data
      rows += data.length
    }

    const { base64, size } = await gzipBase64(JSON.stringify(dump))
    const name = `avizo-${new Date().toISOString().slice(0, 10)}.json.gz`
    const existing = await listBackups(github_token)
    const current = existing.find((file) => file.name === name)

    const upload = await fetch(`${GITHUB}/repos/${REPO}/contents/db/${name}`, {
      method: 'PUT',
      headers: ghHeaders(github_token),
      body: JSON.stringify({
        message: `backup ${name}`,
        content: base64,
        branch: 'main',
        ...(current ? { sha: current.sha } : {}),
      }),
    })
    if (!upload.ok) throw new Error(`github upload: ${upload.status} ${(await upload.text()).slice(0, 200)}`)

    const keep = [name, ...existing.map((file) => file.name)].sort().reverse().slice(0, KEEP)
    const removed: string[] = []
    for (const file of existing) {
      if (keep.includes(file.name)) continue
      const response = await fetch(`${GITHUB}/repos/${REPO}/contents/db/${file.name}`, {
        method: 'DELETE',
        headers: ghHeaders(github_token),
        body: JSON.stringify({ message: `remove ${file.name}`, sha: file.sha, branch: 'main' }),
      })
      if (response.ok) removed.push(file.name)
    }

    return json({ ok: true, file: name, rows, gzip_bytes: size, removed, ms: Date.now() - started })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500)
  }
})
