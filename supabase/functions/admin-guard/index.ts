// Подтверждение входа в админку с нового IP: код приходит в Телеграм.
// Права администратора в базе действуют только в проверенной сессии (см. is_admin()).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const CODE_TTL_MINUTES = 10
const MAX_CODES_PER_HOUR = 3
const MAX_ATTEMPTS = 5
const TRUST_DAYS = 30

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function sessionIdFromJwt(token: string): string | null {
  try {
    const part = token.split('.')[1] ?? ''
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const payload = JSON.parse(atob(padded)) as { session_id?: string }
    return typeof payload.session_id === 'string' ? payload.session_id : null
  } catch {
    return null
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!supabaseUrl || !serviceKey) return json({ error: 'not_configured' }, 500)

  const jwt = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!jwt) return json({ error: 'unauthorized' }, 401)

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${jwt}` },
  })
  if (!userResponse.ok) return json({ error: 'unauthorized' }, 401)
  const user = (await userResponse.json().catch(() => ({}))) as { id?: string }
  if (!user.id) return json({ error: 'unauthorized' }, 401)

  const profileResponse = await fetch(
    `${supabaseUrl}/rest/v1/profiles?select=is_admin,telegram_chat_id&id=eq.${user.id}&limit=1`,
    { headers },
  )
  const profiles = profileResponse.ok
    ? ((await profileResponse.json()) as Array<{ is_admin: boolean; telegram_chat_id: number | null }>)
    : []
  const profile = profiles[0]
  if (!profile?.is_admin) return json({ ok: true, admin: false })

  const sessionId = sessionIdFromJwt(jwt)
  if (!sessionId) return json({ error: 'no_session' }, 400)

  const ip =
    (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() ||
    request.headers.get('cf-connecting-ip') ||
    'unknown'
  const body = (await request.json().catch(() => ({}))) as { action?: string; code?: string }
  const action = String(body.action ?? 'status')

  await fetch(`${supabaseUrl}/rest/v1/admin_sessions?on_conflict=session_id`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ session_id: sessionId, user_id: user.id, ip }),
  })

  const now = new Date().toISOString()
  const trustedResponse = await fetch(
    `${supabaseUrl}/rest/v1/admin_trusted_ips?select=id&user_id=eq.${user.id}&ip=eq.${encodeURIComponent(ip)}&expires_at=gt.${now}&limit=1`,
    { headers },
  )
  const trusted = trustedResponse.ok ? ((await trustedResponse.json()) as Array<{ id: string }>) : []

  if (trusted.length) {
    await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/admin_sessions?session_id=eq.${sessionId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ verified_at: now }),
      }),
      fetch(`${supabaseUrl}/rest/v1/admin_trusted_ips?user_id=eq.${user.id}&ip=eq.${encodeURIComponent(ip)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ last_seen_at: now }),
      }),
    ])
    return json({ ok: true, admin: true, verified: true, needs_code: false, ip })
  }

  if (action === 'status') {
    return json({
      ok: true,
      admin: true,
      verified: false,
      needs_code: true,
      ip,
      channel: profile.telegram_chat_id ? 'telegram' : 'none',
    })
  }

  if (action === 'send') {
    if (!profile.telegram_chat_id) {
      return json({ error: 'no_channel', message: 'Привяжите Телеграм в профиле, чтобы получать код' }, 400)
    }

    const since = new Date(Date.now() - 3600_000).toISOString()
    const recentResponse = await fetch(
      `${supabaseUrl}/rest/v1/admin_login_codes?select=id&user_id=eq.${user.id}&created_at=gte.${since}`,
      { headers },
    )
    const recent = recentResponse.ok ? ((await recentResponse.json()) as unknown[]) : []
    if (recent.length >= MAX_CODES_PER_HOUR) {
      return json({ error: 'rate_limit', message: 'Слишком часто. Попробуйте через час' }, 429)
    }

    const settingsResponse = await fetch(
      `${supabaseUrl}/rest/v1/integration_settings?select=telegram_bot_token&id=eq.main&limit=1`,
      { headers },
    )
    const settings = settingsResponse.ok
      ? ((await settingsResponse.json()) as Array<{ telegram_bot_token: string | null }>)
      : []
    const botToken = (settings[0]?.telegram_bot_token ?? '').trim()
    if (!botToken) return json({ error: 'no_bot', message: 'Бот не настроен' }, 500)

    const code = String(Math.floor(100000 + Math.random() * 900000))
    const codeHash = await sha256(`${code}:${user.id}:${serviceKey.slice(0, 16)}`)
    const expires = new Date(Date.now() + CODE_TTL_MINUTES * 60_000).toISOString()

    await fetch(`${supabaseUrl}/rest/v1/admin_login_codes`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: user.id, session_id: sessionId, code_hash: codeHash, expires_at: expires }),
    })

    const sent = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: profile.telegram_chat_id,
        text: `Код входа в админку Avizo BY: ${code}\nДействует ${CODE_TTL_MINUTES} минут. Никому его не сообщайте.`,
        disable_web_page_preview: true,
      }),
    })
    if (!sent.ok) return json({ error: 'send_failed', message: 'Телеграм не принял сообщение' }, 502)

    return json({ ok: true, sent: true, channel: 'telegram' })
  }

  if (action === 'check') {
    const code = String(body.code ?? '').replace(/\D/g, '')
    if (code.length !== 6) return json({ error: 'bad_code', message: 'Код из 6 цифр' }, 400)

    const codesResponse = await fetch(
      `${supabaseUrl}/rest/v1/admin_login_codes?select=id,code_hash,attempts&user_id=eq.${user.id}&session_id=eq.${sessionId}&used_at=is.null&expires_at=gt.${now}&order=created_at.desc&limit=1`,
      { headers },
    )
    const codes = codesResponse.ok
      ? ((await codesResponse.json()) as Array<{ id: string; code_hash: string; attempts: number }>)
      : []
    const row = codes[0]
    if (!row) return json({ error: 'expired', message: 'Код истек, запросите новый' }, 400)

    const codeHash = await sha256(`${code}:${user.id}:${serviceKey.slice(0, 16)}`)
    if (row.code_hash !== codeHash) {
      const attempts = row.attempts + 1
      await fetch(`${supabaseUrl}/rest/v1/admin_login_codes?id=eq.${row.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ attempts }),
      })
      if (attempts >= MAX_ATTEMPTS) {
        return json({ error: 'too_many', message: 'Слишком много попыток, запросите новый код' }, 429)
      }
      return json({ error: 'bad_code', message: 'Код не подходит' }, 400)
    }

    await fetch(`${supabaseUrl}/rest/v1/admin_login_codes?id=eq.${row.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ used_at: now }),
    })
    await fetch(`${supabaseUrl}/rest/v1/admin_trusted_ips?on_conflict=user_id,ip`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: user.id,
        ip,
        last_seen_at: now,
        expires_at: new Date(Date.now() + TRUST_DAYS * 86_400_000).toISOString(),
      }),
    })
    await fetch(`${supabaseUrl}/rest/v1/admin_sessions?session_id=eq.${sessionId}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ verified_at: now }),
    })

    return json({ ok: true, verified: true })
  }

  return json({ error: 'bad_action' }, 400)
})
