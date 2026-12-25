// Ссылка привязки Telegram для обычного пользователя: бот /start <token> запишет chat_id.
// Токен живёт 15 минут и одноразовый, выдаётся только владельцу аккаунта.
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })

const HEADERS = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS })
  if (request.method !== 'POST') return json({ error: 'method' }, 405)

  const auth = request.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ error: 'нужен вход' }, 401)
  const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SERVICE_KEY, Authorization: auth },
  })
  if (!userResponse.ok) return json({ error: 'нужен вход' }, 401)
  const user = (await userResponse.json()) as { id?: string }
  if (!user.id) return json({ error: 'нужен вход' }, 401)

  const token = crypto.randomUUID().replace(/-/g, '')
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString()
  const inserted = await fetch(`${SUPABASE_URL}/rest/v1/telegram_link_tokens`, {
    method: 'POST',
    headers: { ...HEADERS, Prefer: 'return=minimal' },
    body: JSON.stringify([{ token, user_id: user.id, expires_at: expiresAt }]),
  })
  if (!inserted.ok) return json({ error: 'не удалось создать ссылку' }, 500)

  return json({ ok: true, token, expiresAt })
})
