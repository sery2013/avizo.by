// Применение Google-провайдера из админки.
// Функция проверяет, что вызывающий - администратор, берёт Client ID и секрет
// из настроек сайта и обновляет конфигурацию Supabase Auth через Management API.
// Нужен секрет функции MANAGEMENT_TOKEN (токен доступа Supabase).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  if (!supabaseUrl || !serviceKey) return json({ error: 'not configured' }, 500)

  const authorization = request.headers.get('Authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401)

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: authorization },
  })
  if (!userResponse.ok) return json({ error: 'unauthorized' }, 401)
  const user = (await userResponse.json().catch(() => ({}))) as { id?: string }
  if (!user.id) return json({ error: 'unauthorized' }, 401)

  const serviceHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }

  const adminResponse = await fetch(
    `${supabaseUrl}/rest/v1/profiles?select=is_admin&id=eq.${user.id}&limit=1`,
    { headers: serviceHeaders },
  )
  const adminRows = adminResponse.ok ? ((await adminResponse.json()) as Array<{ is_admin: boolean }>) : []
  if (!adminRows[0]?.is_admin) return json({ error: 'forbidden' }, 403)

  const managementToken = (
    Deno.env.get('MANAGEMENT_TOKEN') ||
    Deno.env.get('SUPABASE_MANAGEMENT_TOKEN') ||
    ''
  ).trim()
  if (!managementToken) {
    return json(
      {
        error:
          'Не настроен токен управления Supabase. Добавьте секрет функции MANAGEMENT_TOKEN, чтобы применять настройки из админки.',
      },
      400,
    )
  }

  const [settingsResponse, integrationResponse] = await Promise.all([
    fetch(`${supabaseUrl}/rest/v1/site_settings?select=google_client_id&id=eq.main&limit=1`, {
      headers: serviceHeaders,
    }),
    fetch(`${supabaseUrl}/rest/v1/integration_settings?select=google_client_secret&id=eq.main&limit=1`, {
      headers: serviceHeaders,
    }),
  ])
  const settingsRows = settingsResponse.ok
    ? ((await settingsResponse.json()) as Array<{ google_client_id: string | null }>)
    : []
  const integrationRows = integrationResponse.ok
    ? ((await integrationResponse.json()) as Array<{ google_client_secret: string | null }>)
    : []
  const clientId = (settingsRows[0]?.google_client_id || '').trim()
  const clientSecret = (integrationRows[0]?.google_client_secret || '').trim()
  if (!clientId || !clientSecret) {
    return json({ error: 'Сначала заполните Client ID и секрет Google и сохраните.' }, 400)
  }

  const projectRef = new URL(supabaseUrl).hostname.split('.')[0]
  const patchResponse = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/config/auth`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${managementToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      external_google_enabled: true,
      external_google_client_id: clientId,
      external_google_secret: clientSecret,
    }),
  })
  if (!patchResponse.ok) {
    return json({ error: `Supabase отклонил настройки: ${patchResponse.status}` }, 400)
  }

  return json({ ok: true, client_id: clientId })
})
