// Вход через Яндекс ID.
// Схема: сайт открывает ?start=1, функция уводит на oauth.yandex.ru,
// Яндекс возвращает code, функция меняет его на профиль, находит или создаёт
// пользователя Supabase и отдаёт сайту одноразовый token_hash.
// Клиент обменивает его на сессию через supabase.auth.verifyOtp().
//
// Секреты функции: YANDEX_CLIENT_ID, YANDEX_CLIENT_SECRET.
// SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY Supabase подставляет сам.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const ALLOWED_REDIRECTS = [
  'https://avizo.by',
  'https://www.avizo.by',
  'https://sery2013.github.io/avizo.by',
  'http://localhost:5173',
  'http://localhost:12000',
]

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function b64url(value: string) {
  return btoa(unescape(encodeURIComponent(value))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function unb64url(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  return decodeURIComponent(escape(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))))
}

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data))
  return btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

async function signState(secret: string, payload: Record<string, unknown>) {
  const body = b64url(JSON.stringify(payload))
  return `${body}.${await hmac(secret, body)}`
}

async function verifyState(secret: string, state: string) {
  const [body, signature] = state.split('.')
  if (!body || !signature) return null
  if ((await hmac(secret, body)) !== signature) return null
  try {
    return JSON.parse(unb64url(body)) as { r?: string; t?: number }
  } catch {
    return null
  }
}

// Схема приложения для возврата из браузера: у неё origin "null", поэтому сверяем адрес целиком.
const APP_SCHEME_REDIRECTS = ['by.avizo.app://auth-callback']

function normalizeRedirect(value: string | null) {
  const fallback = 'https://avizo.by/'
  if (!value) return fallback
  try {
    const url = new URL(value)
    const appScheme = APP_SCHEME_REDIRECTS.some(
      (allowed) => `${url.protocol}//${url.host}${url.pathname}` === allowed,
    )
    if (appScheme) return url.toString()
    const allowed = ALLOWED_REDIRECTS.some(
      (origin) => url.origin === origin || `${url.origin}${url.pathname}` === origin,
    )
    return allowed ? url.toString() : fallback
  } catch {
    return fallback
  }
}

function errorPage(message: string) {
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>Вход через Яндекс</title>` +
      `<body style="font-family:system-ui,sans-serif;padding:40px;text-align:center;color:#0f172a">` +
      `<h2>Не удалось войти через Яндекс</h2><p style="color:#64748b">${message}</p>` +
      `<p><a href="https://avizo.by/" style="color:#2563eb">Вернуться на Avizo BY</a></p></body>`,
    { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!supabaseUrl || !serviceKey) return json({ error: 'yandex login is not configured' }, 500)

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }

  // Ключи можно менять в админке: сначала берём из базы, затем из секретов функции.
  const [settingsRes, integrationRes] = await Promise.all([
    fetch(`${supabaseUrl}/rest/v1/site_settings?select=yandex_client_id&id=eq.main&limit=1`, { headers }),
    fetch(`${supabaseUrl}/rest/v1/integration_settings?select=yandex_client_secret&id=eq.main&limit=1`, { headers }),
  ])
  const settingsRows = settingsRes.ok
    ? ((await settingsRes.json()) as Array<{ yandex_client_id: string | null }>)
    : []
  const integrationRows = integrationRes.ok
    ? ((await integrationRes.json()) as Array<{ yandex_client_secret: string | null }>)
    : []
  const clientId = ((settingsRows[0]?.yandex_client_id || '').trim() || (Deno.env.get('YANDEX_CLIENT_ID') ?? '').trim())
  const clientSecret = (
    (integrationRows[0]?.yandex_client_secret || '').trim() || (Deno.env.get('YANDEX_CLIENT_SECRET') ?? '').trim()
  )
  if (!clientId || !clientSecret) return json({ error: 'yandex login is not configured' }, 500)

  const url = new URL(request.url)
  const functionUrl = `${supabaseUrl}/functions/v1/yandex-auth`
  const stateSecret = Deno.env.get('YANDEX_STATE_SECRET') || serviceKey

  if (url.searchParams.get('start') === '1') {
    const redirectTo = normalizeRedirect(url.searchParams.get('redirect_to'))
    const state = await signState(stateSecret, { r: redirectTo, t: Date.now() })
    const authorize = new URL('https://oauth.yandex.ru/authorize')
    authorize.searchParams.set('response_type', 'code')
    authorize.searchParams.set('client_id', clientId)
    authorize.searchParams.set('redirect_uri', functionUrl)
    authorize.searchParams.set('state', state)
    return Response.redirect(authorize.toString(), 302)
  }

  const code = url.searchParams.get('code')
  if (!code) return errorPage('Яндекс не передал код подтверждения.')

  const state = await verifyState(stateSecret, url.searchParams.get('state') || '')
  const redirectTo = normalizeRedirect(state?.r ?? null)

  const tokenResponse = await fetch('https://oauth.yandex.ru/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  })
  const tokenData = (await tokenResponse.json().catch(() => ({}))) as { access_token?: string }
  if (!tokenResponse.ok || !tokenData.access_token) return errorPage('Яндекс не выдал токен доступа.')

  const infoResponse = await fetch('https://login.yandex.ru/info?format=json', {
    headers: { Authorization: `OAuth ${tokenData.access_token}` },
  })
  const info = (await infoResponse.json().catch(() => ({}))) as {
    id?: string
    login?: string
    default_email?: string
    emails?: string[]
    first_name?: string
    last_name?: string
    default_avatar_id?: string
    is_avatar_empty?: boolean
  }
  if (!infoResponse.ok || !info.id) return errorPage('Не удалось получить профиль Яндекса.')

  const email = (info.default_email || info.emails?.[0] || `ya${info.id}@yandex.avizo.by`).toLowerCase()
  const fullName = [info.first_name, info.last_name].filter(Boolean).join(' ') || info.login || 'Яндекс'
  const avatarUrl =
    info.default_avatar_id && !info.is_avatar_empty
      ? `https://avatars.yandex.net/get-yandex-avatar/${info.default_avatar_id}/islands-200`
      : null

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
          full_name: fullName,
          yandex_id: info.id,
          yandex_login: info.login ?? null,
          avatar_url: avatarUrl,
          provider: 'yandex',
        },
      }),
    })
    // 422 - пользователь уже есть, это нормально: продолжаем выдавать ссылку
    if (!created.ok && created.status !== 422) {
      return errorPage('Не удалось создать аккаунт. Попробуйте позже.')
    }
  }

  const link = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ type: 'magiclink', email }),
  })
  const linkData = (await link.json().catch(() => ({}))) as { hashed_token?: string }
  if (!link.ok || !linkData.hashed_token) return errorPage('Не удалось создать сессию. Попробуйте позже.')

  const back = new URL(redirectTo)
  back.searchParams.set('yandex_token', linkData.hashed_token)
  return Response.redirect(back.toString(), 302)
})
