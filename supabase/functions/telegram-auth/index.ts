// Вход через Telegram Login Widget.
// Виджет присылает подписанные данные пользователя, мы проверяем подпись,
// находим или создаём аккаунт Supabase и возвращаем одноразовый token_hash,
// который клиент обменивает на сессию через supabase.auth.verifyOtp().
//
// Без внешних зависимостей: функция ходит в Auth Admin API обычным fetch,
// поэтому её можно заливать одним файлом.
// Токен бота берётся из админки (integration_settings.telegram_bot_token),
// фолбэк - секрет функции TELEGRAM_BOT_TOKEN. SUPABASE_URL и
// SUPABASE_SERVICE_ROLE_KEY Supabase подставляет сам.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const EMAIL_DOMAIN = 'telegram.avizo.by'
const MAX_AGE_SECONDS = 86400

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function toHex(buffer: ArrayBuffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sign(keyBytes: Uint8Array, data: string) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toHex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!supabaseUrl || !serviceKey) return json({ error: 'telegram login is not configured' }, 500)

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }

  const settings = await fetch(
    `${supabaseUrl}/rest/v1/integration_settings?select=telegram_bot_token&id=eq.main&limit=1`,
    { headers },
  )
  const rows = settings.ok ? ((await settings.json()) as Array<{ telegram_bot_token: string | null }>) : []
  const botToken = (rows[0]?.telegram_bot_token || Deno.env.get('TELEGRAM_BOT_TOKEN') || '').trim()
  if (!botToken) return json({ error: 'telegram login is not configured' }, 500)

  let payload: Record<string, unknown>
  try {
    payload = await request.json()
  } catch {
    return json({ error: 'bad json' }, 400)
  }

  const hash = String(payload.hash ?? '')
  const authDate = Number(payload.auth_date ?? 0)
  const telegramId = String(payload.id ?? '')
  if (!hash || !authDate || !telegramId) return json({ error: 'missing fields' }, 400)

  const dataCheckString = Object.keys(payload)
    .filter((key) => key !== 'hash')
    .sort()
    .map((key) => `${key}=${payload[key]}`)
    .join('\n')

  const secret = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botToken))
  const expected = await sign(new Uint8Array(secret), dataCheckString)
  if (expected !== hash) return json({ error: 'invalid signature' }, 401)
  if (Math.floor(Date.now() / 1000) - authDate > MAX_AGE_SECONDS) return json({ error: 'stale auth_date' }, 401)

  const email = `tg${telegramId}@${EMAIL_DOMAIN}`
  const fullName = [payload.first_name, payload.last_name].filter(Boolean).join(' ')

  const found = await fetch(
    `${supabaseUrl}/rest/v1/profiles?select=id&email=eq.${encodeURIComponent(email)}&limit=1`,
    { headers },
  )
  const existing = found.ok ? ((await found.json()) as Array<{ id: string }>) : []

  if (!existing.length) {
    const created = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email,
        email_confirm: true,
        user_metadata: {
          full_name: fullName || payload.username || 'Telegram',
          telegram_id: telegramId,
          telegram_username: payload.username ?? null,
          avatar_url: payload.photo_url ?? null,
          provider: 'telegram',
        },
      }),
    })
    // 422 - пользователь уже есть, это нормально: продолжаем выдавать ссылку
    if (!created.ok && created.status !== 422) {
      return json({ error: `create user: ${created.status}` }, 400)
    }
  }

  const link = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'magiclink', email }),
  })
  const linkData = (await link.json().catch(() => ({}))) as { hashed_token?: string; msg?: string; message?: string }
  if (!link.ok || !linkData.hashed_token) {
    return json({ error: linkData.msg || linkData.message || `generate link: ${link.status}` }, 400)
  }

  return json({ token_hash: linkData.hashed_token })
})
