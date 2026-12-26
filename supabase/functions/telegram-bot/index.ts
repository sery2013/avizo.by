// Webhook бота @avizo_by_login_bot: привязка Telegram по ссылке t.me/<bot>?start=<token>.
// Раньше привязку делал scripts/notifier.py через getUpdates; с включённым webhook
// Telegram не отдаёт обновления через getUpdates, поэтому вся обработка /start живёт здесь.
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://avizo.by'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function sendMessage(token: string, chatId: number, text: string): Promise<void> {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
  })
}

async function serviceHeaders() {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  return { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
}

async function botToken(supabaseUrl: string): Promise<string> {
  const headers = await serviceHeaders()
  const response = await fetch(
    `${supabaseUrl}/rest/v1/integration_settings?select=telegram_bot_token&id=eq.main&limit=1`,
    { headers },
  )
  if (!response.ok) return ''
  const rows = (await response.json()) as Array<{ telegram_bot_token: string | null }>
  return (rows[0]?.telegram_bot_token ?? '').trim()
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: true })

  const secret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET') ?? ''
  if (!secret || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== secret) {
    return json({ error: 'forbidden' }, 403)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const update = await req.json().catch(() => null)
  const message = update?.message ?? update?.edited_message
  const chatId = message?.chat?.id
  const text = String(message?.text ?? '').trim()
  if (!chatId) return json({ ok: true })

  const token = await botToken(supabaseUrl)
  if (!token) return json({ ok: true })

  if (!text.startsWith('/start')) {
    await sendMessage(
      token,
      chatId,
      `Это бот Avizo BY. Откройте ${SITE_URL} и нажмите «Подтвердить номер» или «Привязать Telegram».`,
    )
    return json({ ok: true })
  }

  const code = text.split(/\s+/)[1] ?? ''
  if (!code) {
    await sendMessage(
      token,
      chatId,
      `Привет! Это бот Avizo BY. Подтверждение номера и уведомления по подборкам включаются на сайте: ${SITE_URL}`,
    )
    return json({ ok: true })
  }

  const headers = await serviceHeaders()
  const found = await fetch(
    `${supabaseUrl}/rest/v1/telegram_link_tokens?select=token,user_id,expires_at&token=eq.${encodeURIComponent(code)}&used_at=is.null&limit=1`,
    { headers },
  )
  const rows = found.ok ? ((await found.json()) as Array<{ token: string; user_id: string; expires_at: string }>) : []
  const row = rows[0]
  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    await sendMessage(token, chatId, `Ссылка устарела. Получите новую на ${SITE_URL}`)
    return json({ ok: true })
  }

  const now = new Date().toISOString()
  await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${row.user_id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      telegram_chat_id: chatId,
      telegram_username: message?.chat?.username ?? null,
      telegram_linked_at: now,
    }),
  })
  await fetch(`${supabaseUrl}/rest/v1/telegram_link_tokens?token=eq.${encodeURIComponent(row.token)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ used_at: now }),
  })

  await sendMessage(
    token,
    chatId,
    'Готово! Telegram подключён. Вернитесь на Avizo BY и нажмите «Получить код» ещё раз - код придёт сюда.',
  )
  return json({ ok: true })
})
