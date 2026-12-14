// Подтверждение номера телефона через Telegram: отправка кода и проверка.
// Токен бота берётся из integration_settings (как у telegram-auth), поэтому
// в клиент и в репозиторий он не попадает.
const BOT = Deno.env.get('TELEGRAM_BOT_USERNAME') ?? 'avizo_by_login_bot'
const CODE_TTL_SECONDS = 600
const MAX_ATTEMPTS = 5
const MAX_PER_HOUR = 3
const MAX_PER_DAY = 10

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('80')) digits = `375${digits.slice(2)}`
  if (digits.length === 9) digits = `375${digits}`
  if (!/^375(25|29|33|44)\d{7}$/.test(digits)) return null
  return digits
}

function maskPhone(phone: string): string {
  const local = phone.slice(3)
  return `+375 (${local.slice(0, 2)}) ${local.slice(2, 5)}-••-${local.slice(7)}`
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }

  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) return json({ error: 'unauthorized' }, 401)

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${jwt}` },
  })
  if (!userResponse.ok) return json({ error: 'unauthorized' }, 401)
  const user = (await userResponse.json()) as { id: string }

  const body = (await req.json().catch(() => ({}))) as { action?: string; phone?: string; code?: string }
  const action = String(body.action ?? '')

  const profileResponse = await fetch(
    `${supabaseUrl}/rest/v1/profiles?select=id,telegram_chat_id,phone,phone_verified_at&id=eq.${user.id}&limit=1`,
    { headers },
  )
  const profiles = profileResponse.ok
    ? ((await profileResponse.json()) as Array<{
        id: string
        telegram_chat_id: number | null
        phone: string | null
        phone_verified_at: string | null
      }>)
    : []
  const profile = profiles[0]
  if (!profile) return json({ error: 'profile_not_found' }, 404)

  if (action === 'status') {
    return json({
      telegram_linked: Boolean(profile.telegram_chat_id),
      phone_verified: Boolean(profile.phone_verified_at),
      phone: profile.phone ? maskPhone(profile.phone) : null,
    })
  }

  if (action !== 'send' && action !== 'check') return json({ error: 'bad_action' }, 400)

  const phone = normalizePhone(String(body.phone ?? ''))
  if (!phone) return json({ error: 'bad_phone', message: 'Проверьте номер телефона' }, 400)

  const settingsResponse = await fetch(
    `${supabaseUrl}/rest/v1/integration_settings?select=telegram_bot_token&id=eq.main&limit=1`,
    { headers },
  )
  const settings = settingsResponse.ok
    ? ((await settingsResponse.json()) as Array<{ telegram_bot_token: string | null }>)
    : []
  const botToken = (settings[0]?.telegram_bot_token ?? '').trim()
  if (!botToken) return json({ error: 'bot_not_configured', message: 'Бот не настроен' }, 500)

  if (action === 'send') {
    const already = await fetch(
      `${supabaseUrl}/rest/v1/profiles?select=id&phone=eq.${phone}&phone_verified_at=not.is.null&id=neq.${user.id}&limit=1`,
      { headers },
    )
    const taken = already.ok ? ((await already.json()) as Array<{ id: string }>) : []
    if (taken.length) {
      return json({ error: 'phone_taken', message: 'Этот номер уже подтверждён другим аккаунтом' }, 409)
    }

    const since = new Date(Date.now() - 3600_000).toISOString()
    const dayAgo = new Date(Date.now() - 86_400_000).toISOString()
    const recentResponse = await fetch(
      `${supabaseUrl}/rest/v1/phone_verifications?select=created_at&user_id=eq.${user.id}&created_at=gte.${dayAgo}`,
      { headers },
    )
    const recent = recentResponse.ok ? ((await recentResponse.json()) as Array<{ created_at: string }>) : []
    const lastHour = recent.filter((row) => row.created_at >= since).length
    if (lastHour >= MAX_PER_HOUR || recent.length >= MAX_PER_DAY) {
      return json({ error: 'rate_limit', message: 'Слишком много попыток. Попробуйте позже' }, 429)
    }

    if (!profile.telegram_chat_id) {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(9)))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('')
      const expires = new Date(Date.now() + 30 * 60_000).toISOString()
      await fetch(`${supabaseUrl}/rest/v1/telegram_link_tokens`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ token, user_id: user.id, expires_at: expires }),
      })
      return json({
        ok: true,
        need_telegram: true,
        deep_link: `https://t.me/${BOT}?start=${token}`,
        message: 'Откройте Telegram и нажмите «Старт», затем вернитесь сюда',
      })
    }

    const code = String(Math.floor(1000 + Math.random() * 9000))
    const secret = Deno.env.get('PHONE_CODE_SECRET') ?? botToken
    const codeHash = await sha256(`${user.id}:${phone}:${code}:${secret}`)
    const expires = new Date(Date.now() + CODE_TTL_SECONDS * 1000).toISOString()

    const inserted = await fetch(`${supabaseUrl}/rest/v1/phone_verifications`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: user.id, phone, code_hash: codeHash, expires_at: expires }),
    })
    if (!inserted.ok) return json({ error: 'store_failed', message: 'Не удалось создать код' }, 500)

    const sent = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: profile.telegram_chat_id,
        text: `Avizo BY: код подтверждения номера ${maskPhone(phone)} — <b>${code}</b>.\nКод действует 10 минут. Никому его не сообщайте.`,
        parse_mode: 'HTML',
      }),
    })
    if (!sent.ok) {
      const detail = await sent.text()
      return json({ error: 'telegram_failed', message: 'Telegram не принял сообщение', detail: detail.slice(0, 200) }, 502)
    }

    return json({ ok: true, sent: true, phone: maskPhone(phone), expires_in: CODE_TTL_SECONDS })
  }

  const code = String(body.code ?? '').replace(/\D/g, '')
  if (code.length !== 4) return json({ error: 'bad_code', message: 'Введите 4 цифры из Telegram' }, 400)

  const rowResponse = await fetch(
    `${supabaseUrl}/rest/v1/phone_verifications?select=id,code_hash,attempts,phone&user_id=eq.${user.id}&consumed_at=is.null&order=created_at.desc&limit=1`,
    { headers },
  )
  const rows = rowResponse.ok
    ? ((await rowResponse.json()) as Array<{ id: string; code_hash: string; attempts: number; phone: string }>)
    : []
  const row = rows[0]
  if (!row) return json({ error: 'code_expired', message: 'Код устарел. Запросите новый' }, 400)
  if (row.attempts >= MAX_ATTEMPTS) {
    return json({ error: 'too_many_attempts', message: 'Слишком много попыток. Запросите новый код' }, 429)
  }
  if (row.phone !== phone) return json({ error: 'phone_mismatch', message: 'Код отправлен на другой номер' }, 400)

  const secret = Deno.env.get('PHONE_CODE_SECRET') ?? botToken
  const expected = await sha256(`${user.id}:${phone}:${code}:${secret}`)
  if (expected !== row.code_hash) {
    await fetch(`${supabaseUrl}/rest/v1/phone_verifications?id=eq.${row.id}`, {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ attempts: row.attempts + 1 }),
    })
    return json({ error: 'code_invalid', message: 'Код неверный. Попробуйте ещё раз' }, 400)
  }

  const now = new Date().toISOString()
  await fetch(`${supabaseUrl}/rest/v1/phone_verifications?id=eq.${row.id}`, {
    method: 'PATCH',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({ consumed_at: now }),
  })
  await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${user.id}`, {
    method: 'PATCH',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({ phone: row.phone, phone_verified_at: now }),
  })

  return json({ ok: true, phone: maskPhone(row.phone) })
})
