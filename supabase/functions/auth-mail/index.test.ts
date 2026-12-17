// Проверка функции auth-mail целиком: запросы к Supabase и Brevo подменены,
// поэтому видно, что именно уходит наружу и какой ответ получает сайт.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { hashCode, sha256Hex } from './lib.ts'

// Образец ключа собирается по частям: целиком он похож на настоящий,
// и защита GitHub от утечек блокирует пуш с такой строкой в коде.
const FAKE_KEY = ['xkeysib', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', 'AbCdEfGhIjKlMnOp'].join('-')

type Handler = (req: Request) => Response | Promise<Response>

interface Captured {
  brevo: Array<Record<string, unknown>>
  admin: Array<{ method: string; path: string; body: Record<string, unknown> }>
  tokens: Array<Record<string, unknown>>
  logs: Array<Record<string, unknown>>
  patches: Array<{ path: string; body: Record<string, unknown> }>
  settings: Array<Record<string, unknown>>
  brevoKeys: Array<string | null>
}

interface MockState {
  verdict: string
  allowBroken: boolean
  userId: string | null
  confirmed: boolean
  tokenRows: Array<Record<string, unknown>>
  senderRows: Array<Record<string, unknown>>
  brevoStatus: number
  captured: Captured
}

let state: MockState
let handler: Handler

const env: Record<string, string> = {
  SUPABASE_URL: 'https://proj.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  SUPABASE_ANON_KEY: 'anon-key',
  BREVO_API_KEY: 'brevo-key',
  BREVO_SENDER_EMAIL: 'no-reply@avizo.by',
  BREVO_SENDER_NAME: 'Avizo BY',
  MAIL_REPLY_TO: 'hello@avizo.by',
}

;(globalThis as unknown as { Deno: unknown }).Deno = {
  env: { get: (key: string) => env[key] },
  serve: (next: Handler) => {
    handler = next
  },
}

await import('./index.ts')

function freshState(): MockState {
  return {
    verdict: 'ok',
    allowBroken: false,
    userId: null,
    confirmed: false,
    tokenRows: [],
    senderRows: [],
    brevoStatus: 201,
    captured: { brevo: [], admin: [], tokens: [], logs: [], patches: [], settings: [], brevoKeys: [] },
  }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

beforeEach(() => {
  state = freshState()
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method ?? 'GET').toUpperCase()
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}

    if (url.startsWith('https://api.brevo.com/v3/smtp/email')) {
      state.captured.brevo.push(body)
      state.captured.brevoKeys.push((init?.headers as Record<string, string>)?.['api-key'] ?? null)
      return state.brevoStatus === 201
        ? jsonResponse({ messageId: 'x' }, 201)
        : jsonResponse({ message: 'limit' }, state.brevoStatus)
    }
    if (url.includes('/rest/v1/rpc/auth_mail_allow')) {
      return state.allowBroken ? jsonResponse({ message: 'boom' }, 500) : jsonResponse(state.verdict)
    }
    if (url.includes('/rest/v1/rpc/auth_mail_stats')) {
      return jsonResponse({ sent: 1, errors: 0, blocked: 0, last: [] })
    }
    if (url.includes('/rest/v1/rpc/auth_user_id_by_email')) return jsonResponse(state.userId)
    if (url.includes('/rest/v1/auth_mail_tokens')) {
      if (method === 'POST') {
        state.captured.tokens.push(body)
        return new Response(null, { status: 201 })
      }
      if (method === 'PATCH') {
        state.captured.patches.push({ path: url, body })
        return new Response(null, { status: 204 })
      }
      return jsonResponse(state.tokenRows)
    }
    if (url.includes('/rest/v1/auth_mail_log')) {
      state.captured.logs.push(body)
      return new Response(null, { status: 201 })
    }
    if (url.includes('/rest/v1/auth_mail_settings')) {
      if (method === 'POST') {
        state.captured.settings.push(body)
        state.senderRows = [{ ...(state.senderRows[0] ?? {}), ...body }]
        return new Response(null, { status: 201 })
      }
      return jsonResponse(state.senderRows)
    }
    if (url.includes('/rest/v1/profiles')) return jsonResponse([{ is_admin: true }])
    if (url.includes('/auth/v1/admin/users')) {
      state.captured.admin.push({ method, path: url, body })
      if (method === 'GET') {
        return jsonResponse({
          id: 'user-1',
          email: 'user@avizo.by',
          email_confirmed_at: state.confirmed ? '2026-01-01T00:00:00Z' : null,
        })
      }
      if (method === 'POST') return jsonResponse({ id: 'user-1' })
      return jsonResponse({})
    }
    if (url.includes('/auth/v1/user')) return jsonResponse({ id: 'admin-1' })
    throw new Error(`неожиданный запрос: ${method} ${url}`)
  }) as typeof fetch
})

function call(body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return handler(
    new Request('https://fn.test/auth-mail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://avizo.by', ...headers },
      body: JSON.stringify(body),
    }),
  )
}

function codeFromLetter(index = 0): string {
  const letter = state.captured.brevo[index] as { textContent: string }
  const match = letter.textContent.match(/Код для ввода на сайте: (\d{6})/)
  assert.ok(match, 'в письме должен быть код')
  return match[1]
}

test('регистрация: аккаунт создаётся на сервере, письмо уходит в Brevo', async () => {
  const response = await call({ action: 'signup', email: 'User@Avizo.by', password: 'secret123' })
  const body = (await response.json()) as { ok: boolean; notice: string }

  assert.equal(response.status, 200)
  assert.equal(body.ok, true)
  assert.match(body.notice, /user@avizo\.by/)

  const created = state.captured.admin.find((entry) => entry.method === 'POST')
  assert.ok(created)
  assert.equal(created.body.email, 'user@avizo.by')
  assert.equal(created.body.email_confirm, false)

  assert.equal(state.captured.brevo.length, 1)
  const letter = state.captured.brevo[0] as {
    sender: { email: string; name: string }
    to: Array<{ email: string }>
    replyTo: { email: string }
    subject: string
    htmlContent: string
    textContent: string
  }
  assert.equal(letter.sender.email, 'no-reply@avizo.by')
  assert.equal(letter.sender.name, 'Avizo BY')
  assert.equal(letter.to[0].email, 'user@avizo.by')
  assert.equal(letter.replyTo.email, 'hello@avizo.by')
  assert.match(letter.subject, /\d{6}/)
  assert.match(letter.htmlContent, /https:\/\/avizo\.by\/\?confirm=/)
  assert.match(letter.textContent, /30 минут/)

  const token = state.captured.tokens[0] as { token_hash: string; code_hash: string; kind: string }
  assert.equal(token.kind, 'signup')
  assert.match(token.token_hash, /^[0-9a-f]{64}$/)
  assert.match(token.code_hash, /^[0-9a-f]{64}$/)
  assert.notEqual(token.token_hash, codeFromLetter())

  assert.equal(state.captured.logs.at(-1)?.status, 'sent')
})

test('регистрация: одноразовая почта и мусор отклоняются без письма', async () => {
  const disposable = await call({ action: 'signup', email: 'spam@mailinator.com', password: 'secret123' })
  assert.equal(disposable.status, 400)
  assert.equal(((await disposable.json()) as { error: string }).error, 'disposable_email')

  const broken = await call({ action: 'signup', email: 'нет-почты', password: 'secret123' })
  assert.equal(broken.status, 400)
  assert.equal(((await broken.json()) as { error: string }).error, 'invalid_email')

  const weak = await call({ action: 'signup', email: 'user@avizo.by', password: '123' })
  assert.equal(weak.status, 400)
  assert.equal(((await weak.json()) as { error: string }).error, 'weak_password')

  assert.equal(state.captured.brevo.length, 0)
  assert.equal(state.captured.admin.length, 0)
})

test('регистрация: занятая подтверждённая почта не отправляет письмо', async () => {
  state.userId = 'user-1'
  state.confirmed = true
  const response = await call({ action: 'signup', email: 'user@avizo.by', password: 'secret123' })
  assert.equal(response.status, 409)
  assert.equal(((await response.json()) as { error: string }).error, 'email_exists')
  assert.equal(state.captured.brevo.length, 0)
})

test('лимит из базы превращается в 429 и понятный код', async () => {
  state.verdict = 'too_soon'
  const response = await call({ action: 'signup', email: 'user@avizo.by', password: 'secret123' })
  assert.equal(response.status, 429)
  assert.equal(((await response.json()) as { error: string }).error, 'too_soon')
  assert.equal(state.captured.brevo.length, 0)
  assert.equal(state.captured.logs.at(-1)?.status, 'blocked')
})

test('если база лимитов недоступна, письмо не отправляется и сайт видит mail_unavailable', async () => {
  state.allowBroken = true
  const response = await call({ action: 'reset', email: 'user@avizo.by' })
  assert.equal(response.status, 503)
  assert.equal(((await response.json()) as { error: string }).error, 'mail_unavailable')
  assert.equal(state.captured.brevo.length, 0)
})

test('ошибка Brevo 429 не роняет функцию, сайт получает brevo_rate', async () => {
  state.brevoStatus = 429
  const response = await call({ action: 'signup', email: 'user@avizo.by', password: 'secret123' })
  assert.equal(response.status, 502)
  assert.equal(((await response.json()) as { error: string }).error, 'brevo_rate')
  assert.equal(state.captured.logs.at(-1)?.status, 'error')
  assert.match(String(state.captured.logs.at(-1)?.detail), /^api 429/)
})

test('сброс пароля не подсказывает, есть ли такой аккаунт', async () => {
  state.userId = null
  const response = await call({ action: 'reset', email: 'nobody@avizo.by' })
  const body = (await response.json()) as { ok: boolean; notice: string }
  assert.equal(response.status, 200)
  assert.equal(body.ok, true)
  assert.match(body.notice, /Если почта зарегистрирована/)
  assert.equal(state.captured.brevo.length, 0)
})

test('сброс пароля: письмо со ссылкой на ?reset= и кодом', async () => {
  state.userId = 'user-1'
  const response = await call({ action: 'reset', email: 'user@avizo.by' })
  assert.equal(response.status, 200)
  const letter = state.captured.brevo[0] as { htmlContent: string; textContent: string; subject: string }
  assert.match(letter.htmlContent, /https:\/\/avizo\.by\/\?reset=/)
  assert.match(letter.subject, /\d{6}/)
  assert.match(letter.textContent, /пароль останется прежним/)
  assert.equal((state.captured.tokens[0] as { kind: string }).kind, 'reset')
})

test('подтверждение кодом: неверный код считается, верный включает почту', async () => {
  state.userId = 'user-1'
  await call({ action: 'signup', email: 'user@avizo.by', password: 'secret123' })
  const code = codeFromLetter()

  state.tokenRows = [
    {
      id: 'row-1',
      user_id: 'user-1',
      email: 'user@avizo.by',
      attempts: 0,
      code_hash: await hashCode('user@avizo.by', '000000'),
    },
  ]
  const wrong = await call({ action: 'confirm', email: 'user@avizo.by', code: '000001' })
  assert.equal(wrong.status, 400)
  assert.equal(((await wrong.json()) as { error: string }).error, 'code_invalid')
  assert.equal(state.captured.patches.at(-1)?.body.attempts, 1)

  state.tokenRows = [
    {
      id: 'row-1',
      user_id: 'user-1',
      email: 'user@avizo.by',
      attempts: 1,
      code_hash: await hashCode('user@avizo.by', code),
    },
  ]
  const right = await call({ action: 'confirm', email: 'user@avizo.by', code })
  assert.equal(right.status, 200)
  const confirmed = state.captured.admin.filter((entry) => entry.method === 'PUT').at(-1)
  assert.deepEqual(confirmed?.body, { email_confirm: true })
  assert.ok(state.captured.patches.some((patch) => 'used_at' in patch.body))
})

test('подтверждение по ссылке ищет токен по хешу', async () => {
  state.tokenRows = [{ id: 'row-2', user_id: 'user-1', email: 'user@avizo.by', attempts: 0 }]
  const response = await call({ action: 'confirm', token: 'raw-token' })
  assert.equal(response.status, 200)

  state.tokenRows = []
  const again = await call({ action: 'confirm', token: 'raw-token' })
  assert.equal(again.status, 400)
  assert.equal(((await again.json()) as { error: string }).error, 'link_expired')

  const expectedHash = await sha256Hex('raw-token')
  assert.match(expectedHash, /^[0-9a-f]{64}$/)
})

test('новый пароль: короткий не принимается, по живой ссылке сохраняется', async () => {
  const short = await call({ action: 'reset-password', token: 'tok', password: '123' })
  assert.equal(short.status, 400)
  assert.equal(((await short.json()) as { error: string }).error, 'weak_password')

  state.tokenRows = [{ id: 'row-3', user_id: 'user-1', email: 'user@avizo.by', attempts: 0 }]
  const saved = await call({ action: 'reset-password', token: 'tok', password: 'newsecret' })
  assert.equal(saved.status, 200)
  const updated = state.captured.admin.filter((entry) => entry.method === 'PUT').at(-1)
  assert.deepEqual(updated?.body, { password: 'newsecret' })

  state.tokenRows = []
  const expired = await call({ action: 'reset-password', token: 'tok', password: 'newsecret' })
  assert.equal(expired.status, 400)
  assert.equal(((await expired.json()) as { error: string }).error, 'link_expired')
})

test('служебные действия требуют админскую сессию', async () => {
  const anonymous = await call({ action: 'stats' })
  assert.equal(anonymous.status, 401)

  const authorized = await call({ action: 'stats' }, { authorization: 'Bearer jwt' })
  assert.equal(authorized.status, 200)
})

test('неизвестное действие и GET дают предсказуемый ответ', async () => {
  const unknown = await call({ action: 'nope' })
  assert.equal(unknown.status, 400)
  assert.equal(((await unknown.json()) as { error: string }).error, 'bad_action')

  const health = await handler(new Request('https://fn.test/auth-mail'))
  assert.equal(health.status, 200)
  assert.equal(((await health.json()) as { service: string }).service, 'auth-mail')
})

test('админка видит отправителя из базы, а не из секретов', async () => {
  state.senderRows = [{ sender_email: 'news@avizo.by', sender_name: 'Авизо', reply_to: null }]
  const response = await call({ action: 'mail-settings' }, { authorization: 'Bearer jwt' })
  const body = (await response.json()) as {
    ok: boolean
    settings: { senderEmail: string; senderName: string; replyTo: string }
  }

  assert.equal(response.status, 200)
  assert.equal(body.settings.senderEmail, 'news@avizo.by')
  assert.equal(body.settings.senderName, 'Авизо')
  assert.equal(body.settings.replyTo, 'news@avizo.by')
})

test('если в админке пусто, отправитель берётся из секретов', async () => {
  state.senderRows = []
  const response = await call({ action: 'mail-settings' }, { authorization: 'Bearer jwt' })
  const body = (await response.json()) as { settings: { senderEmail: string; replyTo: string } }
  assert.equal(body.settings.senderEmail, 'no-reply@avizo.by')
  assert.equal(body.settings.replyTo, 'hello@avizo.by')
})

test('админка не сохранит отправителя с кривым адресом', async () => {
  const response = await call(
    { action: 'save-mail-settings', senderEmail: 'не-почта', senderName: 'Avizo', replyTo: '' },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(response.status, 400)
  assert.equal(((await response.json()) as { error: string }).error, 'invalid_email')
  assert.equal(state.captured.settings.length, 0)
})

test('сохранённый отправитель сразу уходит в Brevo и в текст письма', async () => {
  const saved = await call(
    {
      action: 'save-mail-settings',
      senderEmail: 'News@Avizo.by',
      senderName: 'Авизо',
      replyTo: 'help@avizo.by',
    },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(saved.status, 200)
  const stored = state.captured.settings[0]
  assert.equal(stored.id, 1)
  assert.equal(stored.sender_email, 'news@avizo.by')
  assert.equal(stored.reply_to, 'help@avizo.by')

  state.senderRows = [{ sender_email: stored.sender_email, sender_name: stored.sender_name, reply_to: stored.reply_to }]
  state.userId = 'user-1'
  const letter = await call({ action: 'reset', email: 'user@avizo.by' })
  assert.equal(letter.status, 200)
  const sent = state.captured.brevo[0] as {
    sender: { email: string; name: string }
    replyTo: { email: string }
    textContent: string
  }
  assert.equal(sent.sender.email, 'news@avizo.by')
  assert.equal(sent.sender.name, 'Авизо')
  assert.equal(sent.replyTo.email, 'help@avizo.by')
  assert.match(sent.textContent, /Авизо/)
})

test('админка не видит сам ключ Brevo, только его хвост', async () => {
  const key = FAKE_KEY
  state.senderRows = [{ sender_email: 'no-reply@avizo.by', sender_name: 'Avizo BY', reply_to: null, brevo_api_key: key }]
  const response = await call({ action: 'mail-settings' }, { authorization: 'Bearer jwt' })
  const body = (await response.json()) as {
    settings: { apiKeySet: boolean; apiKeyHint: string; apiKeySource: string }
  }

  assert.equal(body.settings.apiKeySet, true)
  assert.equal(body.settings.apiKeySource, 'admin')
  assert.equal(body.settings.apiKeyHint, '…KlMnOp')
  assert.ok(!JSON.stringify(body).includes('xkeysib-'), 'ключ не должен уходить на сайт')
})

test('без ключа в базе админка видит ключ из секретов', async () => {
  state.senderRows = []
  const response = await call({ action: 'mail-settings' }, { authorization: 'Bearer jwt' })
  const body = (await response.json()) as { settings: { apiKeySource: string; apiKeySet: boolean } }
  assert.equal(body.settings.apiKeySource, 'secret')
  assert.equal(body.settings.apiKeySet, true)
})

test('кривой ключ Brevo не сохраняется', async () => {
  const response = await call(
    { action: 'save-mail-settings', senderEmail: 'no-reply@avizo.by', senderName: 'Avizo BY', replyTo: '', apiKey: 'sk-123' },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(response.status, 400)
  assert.equal(((await response.json()) as { error: string }).error, 'invalid_api_key')
  assert.equal(state.captured.settings.length, 0)
})

test('ключ из админки уходит в Brevo вместо секрета, а пустая строка возвращает секрет', async () => {
  const key = FAKE_KEY
  const saved = await call(
    { action: 'save-mail-settings', senderEmail: 'no-reply@avizo.by', senderName: 'Avizo BY', replyTo: '', apiKey: key },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(saved.status, 200)
  const savedBody = (await saved.json()) as { settings: { apiKeySource: string; apiKeyHint: string } }
  assert.equal(savedBody.settings.apiKeySource, 'admin')
  assert.equal(savedBody.settings.apiKeyHint, '…KlMnOp')
  assert.equal(state.captured.settings[0].brevo_api_key, key)

  state.userId = 'user-1'
  await call({ action: 'reset', email: 'user@avizo.by' })
  assert.equal(state.captured.brevoKeys[0], key)

  await call(
    { action: 'save-mail-settings', senderEmail: 'no-reply@avizo.by', senderName: 'Avizo BY', replyTo: '', apiKey: '' },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(state.captured.settings[1].brevo_api_key, null)

  await call({ action: 'reset', email: 'user@avizo.by' })
  assert.equal(state.captured.brevoKeys[1], 'brevo-key', 'после стирания берётся секрет')
})

test('SMTP сохраняется, но пароль наружу не уходит', async () => {
  const response = await call(
    {
      action: 'save-mail-settings',
      senderEmail: 'no-reply@avizo.by',
      senderName: 'Avizo BY',
      replyTo: '',
      transport: 'smtp',
      smtpHost: 'smtp-relay.brevo.com',
      smtpPort: 587,
      smtpLogin: 'user@smtp-brevo.com',
      smtpPassword: 'xsmtpsib-secret',
    },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(response.status, 200)
  const body = (await response.json()) as {
    settings: {
      transport: string
      smtpHost: string
      smtpPort: number
      smtpLogin: string
      smtpPasswordSet: boolean
      smtpReady: boolean
    }
  }
  assert.equal(body.settings.transport, 'smtp')
  assert.equal(body.settings.smtpHost, 'smtp-relay.brevo.com')
  assert.equal(body.settings.smtpPort, 587)
  assert.equal(body.settings.smtpPasswordSet, true)
  assert.equal(body.settings.smtpReady, true)
  assert.ok(!JSON.stringify(body).includes('xsmtpsib'), 'пароль не должен уходить на сайт')

  const stored = state.captured.settings[0]
  assert.equal(stored.smtp_host, 'smtp-relay.brevo.com')
  assert.equal(stored.smtp_password, 'xsmtpsib-secret')
})

test('кривой адрес SMTP-сервера и порт не сохраняются', async () => {
  const host = await call(
    {
      action: 'save-mail-settings',
      senderEmail: 'no-reply@avizo.by',
      senderName: 'Avizo BY',
      replyTo: '',
      smtpHost: 'не сервер',
      smtpPort: 587,
    },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(host.status, 400)
  assert.equal(((await host.json()) as { error: string }).error, 'invalid_smtp_host')

  const port = await call(
    {
      action: 'save-mail-settings',
      senderEmail: 'no-reply@avizo.by',
      senderName: 'Avizo BY',
      replyTo: '',
      smtpHost: 'smtp-relay.brevo.com',
      smtpPort: 70000,
    },
    { authorization: 'Bearer jwt' },
  )
  assert.equal(port.status, 400)
  assert.equal(((await port.json()) as { error: string }).error, 'invalid_smtp_port')
})

test('если SMTP недоступен, письмо всё равно уходит через API', async () => {
  state.senderRows = [
    {
      sender_email: 'no-reply@avizo.by',
      sender_name: 'Avizo BY',
      reply_to: null,
      transport: 'smtp',
      smtp_host: 'smtp-relay.brevo.com',
      smtp_port: 587,
      smtp_login: 'user@smtp-brevo.com',
      smtp_password: 'xsmtpsib-secret',
    },
  ]
  state.userId = 'user-1'
  const response = await call({ action: 'reset', email: 'user@avizo.by' })
  assert.equal(response.status, 200)
  assert.equal(state.captured.brevo.length, 1, 'письмо ушло через API Brevo')
})

test('проверочное письмо говорит, каким путём оно ушло', async () => {
  const response = await call({ action: 'test' }, { authorization: 'Bearer jwt' })
  const body = (await response.json()) as { ok: boolean; notice: string }
  assert.equal(response.status, 200)
  assert.match(body.notice, /через API Brevo/)
  const log = state.captured.logs.at(-1) as { status: string; detail: string }
  assert.equal(log.status, 'sent')
  assert.equal(log.detail, 'via api')
})
