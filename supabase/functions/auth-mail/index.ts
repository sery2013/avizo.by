// Письма сайта: подтверждение регистрации и сброс пароля.
// Отправка идёт через REST API Brevo, ключ живёт только в секретах функции
// и на фронтенд не попадает.
//
// Секреты: BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME,
//          MAIL_REPLY_TO (необязательно), SITE_URL (необязательно),
//          TURNSTILE_SECRET (необязательно).
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY Supabase подставляет сам.
//
// Действия (поле action): signup, resend, confirm, reset, reset-password, test, stats,
//          mail-settings, save-mail-settings.
//
// Письмо можно отправить двумя способами: через API Brevo или по SMTP. Способ
// выбирается в админке. Если SMTP не ответил, письмо всё равно уходит через API.
//
// Отправитель и ключ Brevo можно менять из админки: они лежат в таблице
// auth_mail_settings, а секреты остаются запасным значением. Ключ наружу
// не отдаётся: админка видит только, задан он или нет.

import { isSmtpReady, sendSmtp, type SmtpConfig } from './smtp.ts'
import {
  brevoErrorMessage,
  hashCode,
  isDisposableEmail,
  isValidEmail,
  normalizeEmail,
  randomCode,
  randomToken,
  resetMail,
  sha256Hex,
  signupMail,
  TOKEN_MINUTES,
  type MailKind,
  type MailParts,
} from './lib.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const SUPABASE_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '')
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const BREVO_KEY = (Deno.env.get('BREVO_API_KEY') ?? '').trim()
const SENDER_EMAIL = (Deno.env.get('BREVO_SENDER_EMAIL') ?? '').trim()
const SENDER_NAME = (Deno.env.get('BREVO_SENDER_NAME') ?? 'Avizo BY').trim()
const REPLY_TO = (Deno.env.get('MAIL_REPLY_TO') ?? SENDER_EMAIL).trim()
const TURNSTILE_SECRET = (Deno.env.get('TURNSTILE_SECRET') ?? '').trim()

const DEFAULT_SITE = 'https://avizo.by'
const ALLOWED_SITES = ['https://avizo.by', 'https://www.avizo.by', 'http://localhost:5173', 'http://localhost:12000']
const MAX_CODE_ATTEMPTS = 5
const MIN_PASSWORD = 6

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function fail(code: string, status = 400, extra: Record<string, unknown> = {}) {
  return json({ ok: false, error: code, ...extra }, status)
}

function clientIp(req: Request): string | null {
  const forwarded = req.headers.get('x-forwarded-for') ?? ''
  const first = forwarded.split(',')[0]?.trim()
  if (first) return first
  return req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || null
}

/** Ссылки в письмах ведут только на разрешённые адреса, чтобы письмо нельзя было превратить в редирект. */
function siteUrl(req: Request): string {
  const fromEnv = (Deno.env.get('SITE_URL') ?? '').trim()
  const origin = (req.headers.get('origin') ?? '').replace(/\/+$/, '')
  if (origin && ALLOWED_SITES.includes(origin)) return origin
  if (fromEnv && ALLOWED_SITES.includes(fromEnv.replace(/\/+$/, ''))) return fromEnv
  return DEFAULT_SITE
}

async function rest(path: string, init: RequestInit = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  })
  return response
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T | null> {
  const response = await rest(`/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) })
  if (!response.ok) return null
  return (await response.json()) as T
}

async function authAdmin(path: string, init: RequestInit = {}) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/admin${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  })
  const body = await response.text()
  let parsed: Record<string, unknown> | null = null
  try {
    parsed = body ? (JSON.parse(body) as Record<string, unknown>) : null
  } catch {
    parsed = null
  }
  return { ok: response.ok, status: response.status, body: parsed, raw: body }
}

async function userIdByEmail(email: string): Promise<string | null> {
  const id = await rpc<string | null>('auth_user_id_by_email', { p_email: email })
  return typeof id === 'string' && id ? id : null
}

async function userIsConfirmed(userId: string): Promise<boolean> {
  const result = await authAdmin(`/users/${userId}`)
  return Boolean(result.body?.email_confirmed_at)
}

interface Sender {
  email: string
  name: string
  replyTo: string
}

type Transport = 'auto' | 'api' | 'smtp'

interface MailConfig {
  sender: Sender
  apiKey: string
  apiKeySource: 'admin' | 'secret' | 'none'
  transport: Transport
  smtp: SmtpConfig | null
  smtpForm: { host: string; port: number; login: string; passwordSet: boolean }
}

const ENV_SENDER: Sender = { email: SENDER_EMAIL, name: SENDER_NAME, replyTo: REPLY_TO }
const ENV_CONFIG: MailConfig = {
  sender: ENV_SENDER,
  apiKey: BREVO_KEY,
  apiKeySource: BREVO_KEY ? 'secret' : 'none',
  transport: 'auto',
  smtp: null,
  smtpForm: { host: '', port: 587, login: '', passwordSet: false },
}

// Настройки из админки важнее секретов: так их можно поменять без передеплоя.
async function loadMailConfig(): Promise<MailConfig> {
  try {
    const response = await rest(
      '/auth_mail_settings?id=eq.1&select=sender_email,sender_name,reply_to,brevo_api_key,transport,smtp_host,smtp_port,smtp_login,smtp_password&limit=1',
    )
    if (!response.ok) return ENV_CONFIG
    const rows = (await response.json()) as Array<{
      sender_email?: string | null
      sender_name?: string | null
      reply_to?: string | null
      brevo_api_key?: string | null
      transport?: string | null
      smtp_host?: string | null
      smtp_port?: number | null
      smtp_login?: string | null
      smtp_password?: string | null
    }>
    const row = rows[0]
    if (!row) return ENV_CONFIG
    const email = (row.sender_email ?? '').trim() || ENV_SENDER.email
    const storedKey = (row.brevo_api_key ?? '').trim()
    const host = (row.smtp_host ?? '').trim()
    const login = (row.smtp_login ?? '').trim()
    const password = (row.smtp_password ?? '').trim()
    const port = Number(row.smtp_port ?? 0) || 587
    const smtp: SmtpConfig | null = host && login && password ? { host, port, login, password } : null
    const transport: Transport =
      row.transport === 'api' || row.transport === 'smtp' ? row.transport : 'auto'
    return {
      sender: {
        email,
        name: (row.sender_name ?? '').trim() || ENV_SENDER.name,
        replyTo: (row.reply_to ?? '').trim() || email,
      },
      apiKey: storedKey || BREVO_KEY,
      apiKeySource: storedKey ? 'admin' : BREVO_KEY ? 'secret' : 'none',
      transport,
      smtp,
      smtpForm: { host, port, login, passwordSet: Boolean(password) },
    }
  } catch {
    return ENV_CONFIG
  }
}

async function allowSend(email: string, kind: MailKind, ip: string | null): Promise<string> {
  const verdict = await rpc<string>('auth_mail_allow', { p_email: email, p_kind: kind, p_ip: ip })
  // Без ответа базы лимиты проверить нельзя, а молча слать письма нельзя тем более.
  return typeof verdict === 'string' ? verdict : 'mail_unavailable'
}

async function logSend(
  email: string,
  kind: string,
  ip: string | null,
  status: 'sent' | 'error' | 'blocked',
  detail: string | null,
) {
  await rest('/auth_mail_log', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ email, kind, ip, status, detail: detail?.slice(0, 300) ?? null }),
  }).catch(() => undefined)
}

async function saveToken(email: string, userId: string, kind: MailKind, ip: string | null) {
  const token = randomToken()
  const code = randomCode()
  const expiresAt = new Date(Date.now() + TOKEN_MINUTES * 60_000).toISOString()
  const response = await rest('/auth_mail_tokens', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      user_id: userId,
      email,
      kind,
      token_hash: await sha256Hex(token),
      code_hash: await hashCode(email, code),
      expires_at: expiresAt,
      ip,
    }),
  })
  if (!response.ok) throw new Error(`token insert failed: ${response.status}`)
  return { token, code }
}

type Failure = { error: string; detail: string }

async function sendBrevo(email: string, mail: MailParts, config: MailConfig): Promise<Failure | null> {
  const { sender } = config
  if (!config.apiKey || !sender.email) return { error: 'mail_not_configured', detail: 'нет ключа или адреса' }
  const payload = {
    sender: { email: sender.email, name: sender.name },
    to: [{ email }],
    replyTo: sender.replyTo ? { email: sender.replyTo, name: sender.name } : undefined,
    subject: mail.subject,
    htmlContent: mail.html,
    textContent: mail.text,
    headers: { 'List-Unsubscribe': `<mailto:${sender.replyTo || sender.email}?subject=unsubscribe>` },
    tags: ['auth'],
  }
  let response: Response
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': config.apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    })
  } catch (error) {
    return {
      error: 'brevo_unreachable',
      detail: error instanceof Error ? error.message : 'нет ответа',
    }
  }
  if (response.ok) return null
  const text = await response.text().catch(() => '')
  const detail = `${response.status}: ${text.replace(/\s+/g, ' ').slice(0, 160)}`
  // Brevo умеет пускать отправку только с разрешённых IP: тогда он отвечает 401 и просит добавить адрес.
  if (/unrecogni[sz]ed IP|authori[sz]ed IP/i.test(text)) return { error: 'brevo_ip', detail }
  return { error: brevoErrorMessage(response.status, text), detail }
}

function smtpMessage(to: string, mail: MailParts, config: MailConfig) {
  return {
    from: { email: config.sender.email, name: config.sender.name },
    to,
    replyTo: config.sender.replyTo,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  }
}

// Способ отправки из админки. Если выбранный не сработал, пробуем второй:
// так письмо не теряется из-за одного недоступного канала.
type SendResult = { error: string | null; channel: 'api' | 'smtp' | null; detail?: string }

async function sendLetter(to: string, mail: MailParts, config: MailConfig): Promise<SendResult> {
  const apiReady = Boolean(config.apiKey)
  const smtpReady = isSmtpReady(config.smtp)
  const order: Array<'api' | 'smtp'> =
    config.transport === 'api'
      ? ['api']
      : config.transport === 'smtp'
        ? ['smtp', 'api']
        : apiReady
          ? ['api', 'smtp']
          : ['smtp', 'api']

  let last: string | null = 'mail_not_configured'
  let detail: string | undefined
  for (const step of order) {
    if (step === 'api' && apiReady) {
      const failure = await sendBrevo(to, mail, config)
      if (!failure) return { error: null, channel: 'api', detail }
      last = failure.error
      detail = `api ${failure.detail}`
    }
    if (step === 'smtp' && smtpReady) {
      const failure = await sendSmtp(config.smtp as SmtpConfig, smtpMessage(to, mail, config))
      if (!failure) return { error: null, channel: 'smtp' }
      last = failure.error
      detail = [detail, `smtp ${failure.detail}`].filter(Boolean).join(' | ')
    }
  }
  return { error: last, channel: null, detail }
}

async function verifyTurnstile(token: unknown, ip: string | null): Promise<boolean> {
  if (!TURNSTILE_SECRET) return true
  if (typeof token !== 'string' || !token) return false
  const body = new URLSearchParams({ secret: TURNSTILE_SECRET, response: token })
  if (ip) body.set('remoteip', ip)
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    })
    const result = (await response.json()) as { success?: boolean }
    return Boolean(result.success)
  } catch {
    return false
  }
}

function checkAddress(email: string) {
  if (!isValidEmail(email)) return 'invalid_email'
  if (isDisposableEmail(email)) return 'disposable_email'
  return null
}

function mailFor(kind: MailKind, token: string, code: string, site: string, senderName: string): MailParts {
  const options = { senderName, siteUrl: site, token, code, minutes: TOKEN_MINUTES }
  return kind === 'signup' ? signupMail(options) : resetMail(options)
}

async function deliver(
  email: string,
  userId: string,
  kind: MailKind,
  ip: string | null,
  site: string,
  config: MailConfig,
): Promise<SendResult> {
  const { token, code } = await saveToken(email, userId, kind, ip)
  const { error, channel, detail } = await sendLetter(
    email,
    mailFor(kind, token, code, site, config.sender.name),
    config,
  )
  const note = error ? (detail ?? error) : `via ${channel}${detail ? `, ${detail}` : ''}`
  await logSend(email, kind, ip, error ? 'error' : 'sent', note.slice(0, 300))
  return { error, channel }
}

async function handleSignup(body: Record<string, unknown>, ip: string | null, site: string) {
  const email = normalizeEmail(body.email)
  const password = typeof body.password === 'string' ? body.password : ''
  const addressProblem = checkAddress(email)
  if (addressProblem) return fail(addressProblem, 400)
  if (password.length < MIN_PASSWORD) return fail('weak_password', 400)
  if (!(await verifyTurnstile(body.captchaToken, ip))) return fail('captcha_failed', 400)

  const verdict = await allowSend(email, 'signup', ip)
  if (verdict !== 'ok') {
    await logSend(email, 'signup', ip, 'blocked', verdict)
    return fail(verdict, verdict === 'mail_unavailable' ? 503 : 429)
  }

  let userId = await userIdByEmail(email)
  if (userId) {
    if (await userIsConfirmed(userId)) return fail('email_exists', 409)
    const updated = await authAdmin(`/users/${userId}`, { method: 'PUT', body: JSON.stringify({ password }) })
    if (!updated.ok) return fail('signup_failed', 500)
  } else {
    const created = await authAdmin('/users', {
      method: 'POST',
      body: JSON.stringify({ email, password, email_confirm: false }),
    })
    if (!created.ok) {
      const message = String(created.body?.msg ?? created.body?.message ?? created.raw).toLowerCase()
      if (message.includes('already')) return fail('email_exists', 409)
      if (message.includes('password')) return fail('weak_password', 400)
      return fail('signup_failed', 500)
    }
    userId = typeof created.body?.id === 'string' ? created.body.id : null
  }
  if (!userId) return fail('signup_failed', 500)

  const sent = await deliver(email, userId, 'signup', ip, site, await loadMailConfig())
  if (sent.error) return fail(sent.error, 502)
  return json({ ok: true, notice: `Письмо с кодом отправлено на ${email}. Код действует ${TOKEN_MINUTES} минут.` })
}

async function handleResend(body: Record<string, unknown>, ip: string | null, site: string) {
  const email = normalizeEmail(body.email)
  const addressProblem = checkAddress(email)
  if (addressProblem) return fail(addressProblem, 400)
  if (!(await verifyTurnstile(body.captchaToken, ip))) return fail('captcha_failed', 400)

  const verdict = await allowSend(email, 'signup', ip)
  if (verdict !== 'ok') {
    await logSend(email, 'signup', ip, 'blocked', verdict)
    return fail(verdict, verdict === 'mail_unavailable' ? 503 : 429)
  }

  const userId = await userIdByEmail(email)
  if (!userId) {
    await logSend(email, 'signup', ip, 'blocked', 'no_user')
    return json({ ok: true })
  }
  if (await userIsConfirmed(userId)) {
    await logSend(email, 'signup', ip, 'blocked', 'already_confirmed')
    return fail('already_confirmed', 409)
  }

  const sent = await deliver(email, userId, 'signup', ip, site, await loadMailConfig())
  if (sent.error) return fail(sent.error, 502)
  return json({ ok: true, notice: `Письмо отправлено повторно. Код действует ${TOKEN_MINUTES} минут.` })
}

async function findToken(hash: string, kind: MailKind) {
  const now = encodeURIComponent(new Date().toISOString())
  const response = await rest(
    `/auth_mail_tokens?token_hash=eq.${hash}&kind=eq.${kind}&used_at=is.null&expires_at=gt.${now}&select=id,user_id,email,attempts&limit=1`,
  )
  if (!response.ok) return null
  const rows = (await response.json()) as Array<{ id: string; user_id: string; email: string; attempts: number }>
  return rows[0] ?? null
}

async function markUsed(id: string) {
  await rest(`/auth_mail_tokens?id=eq.${id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ used_at: new Date().toISOString() }),
  })
}

async function handleConfirm(body: Record<string, unknown>) {
  const token = typeof body.token === 'string' ? body.token.trim() : ''
  const email = normalizeEmail(body.email)
  const code = typeof body.code === 'string' ? body.code.trim() : ''

  if (token) {
    const row = await findToken(await sha256Hex(token), 'signup')
    if (!row) return fail('link_expired', 400)
    const updated = await authAdmin(`/users/${row.user_id}`, {
      method: 'PUT',
      body: JSON.stringify({ email_confirm: true }),
    })
    if (!updated.ok) return fail('confirm_failed', 500)
    await markUsed(row.id)
    return json({ ok: true, email: row.email })
  }

  if (!email || !/^\d{4,8}$/.test(code)) return fail('code_invalid', 400)
  const now = encodeURIComponent(new Date().toISOString())
  const response = await rest(
    `/auth_mail_tokens?email=eq.${encodeURIComponent(email)}&kind=eq.signup&used_at=is.null&expires_at=gt.${now}&select=id,user_id,email,attempts,code_hash&order=created_at.desc&limit=1`,
  )
  if (!response.ok) return fail('confirm_failed', 500)
  const rows = (await response.json()) as Array<{
    id: string
    user_id: string
    email: string
    attempts: number
    code_hash: string | null
  }>
  const row = rows[0]
  if (!row) return fail('link_expired', 400)
  if (row.attempts >= MAX_CODE_ATTEMPTS) return fail('too_many_attempts', 429)
  if (row.code_hash !== (await hashCode(email, code))) {
    await rest(`/auth_mail_tokens?id=eq.${row.id}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ attempts: row.attempts + 1 }),
    })
    return fail('code_invalid', 400)
  }
  const updated = await authAdmin(`/users/${row.user_id}`, {
    method: 'PUT',
    body: JSON.stringify({ email_confirm: true }),
  })
  if (!updated.ok) return fail('confirm_failed', 500)
  await markUsed(row.id)
  return json({ ok: true, email: row.email })
}

async function handleReset(body: Record<string, unknown>, ip: string | null, site: string) {
  const email = normalizeEmail(body.email)
  const addressProblem = checkAddress(email)
  if (addressProblem) return fail(addressProblem, 400)
  if (!(await verifyTurnstile(body.captchaToken, ip))) return fail('captcha_failed', 400)

  const verdict = await allowSend(email, 'reset', ip)
  if (verdict !== 'ok') {
    await logSend(email, 'reset', ip, 'blocked', verdict)
    return fail(verdict, verdict === 'mail_unavailable' ? 503 : 429)
  }

  const userId = await userIdByEmail(email)
  if (!userId) {
    // Не подсказываем, есть ли такой аккаунт: ответ всегда одинаковый.
    await logSend(email, 'reset', ip, 'blocked', 'no_user')
    return json({ ok: true, notice: 'Если почта зарегистрирована, письмо уже отправлено.' })
  }

  const sent = await deliver(email, userId, 'reset', ip, site, await loadMailConfig())
  if (sent.error) return fail(sent.error, 502)
  return json({ ok: true, notice: `Письмо со ссылкой отправлено на ${email}. Ссылка действует ${TOKEN_MINUTES} минут.` })
}

async function handleResetPassword(body: Record<string, unknown>) {
  const token = typeof body.token === 'string' ? body.token.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!token) return fail('link_expired', 400)
  if (password.length < MIN_PASSWORD) return fail('weak_password', 400)

  const row = await findToken(await sha256Hex(token), 'reset')
  if (!row) return fail('link_expired', 400)

  const updated = await authAdmin(`/users/${row.user_id}`, { method: 'PUT', body: JSON.stringify({ password }) })
  if (!updated.ok) {
    const message = String(updated.body?.msg ?? updated.body?.message ?? '').toLowerCase()
    if (message.includes('password')) return fail('weak_password', 400)
    return fail('reset_failed', 500)
  }
  await markUsed(row.id)
  await rest(`/auth_mail_tokens?user_id=eq.${row.user_id}&kind=eq.reset&used_at=is.null`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ used_at: new Date().toISOString() }),
  })
  return json({ ok: true, email: row.email })
}

async function callerId(req: Request): Promise<string | null> {
  const auth = req.headers.get('authorization') ?? ''
  if (!auth.toLowerCase().startsWith('bearer ')) return null
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY, Authorization: auth },
  })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string }
  return typeof user.id === 'string' ? user.id : null
}

async function isAdmin(userId: string): Promise<boolean> {
  const response = await rest(`/profiles?id=eq.${userId}&select=is_admin&limit=1`)
  if (!response.ok) return false
  const rows = (await response.json()) as Array<{ is_admin?: boolean }>
  return Boolean(rows[0]?.is_admin)
}

async function handleTest(req: Request, ip: string | null, site: string) {
  const id = await callerId(req)
  if (!id) return fail('unauthorized', 401)
  if (!(await isAdmin(id))) return fail('forbidden', 403)
  const admin = await authAdmin(`/users/${id}`)
  const email = normalizeEmail(admin.body?.email)
  if (!email) return fail('unauthorized', 401)

  const verdict = await allowSend(email, 'reset', ip)
  if (verdict !== 'ok') {
    await logSend(email, 'reset', ip, 'blocked', verdict)
    return fail(verdict, verdict === 'mail_unavailable' ? 503 : 429)
  }
  const sent = await deliver(email, id, 'reset', ip, site, await loadMailConfig())
  if (sent.error) return fail(sent.error, 502, sent.detail ? { detail: sent.detail } : {})
  const channel = sent.channel === 'smtp' ? 'SMTP' : 'API Brevo'
  return json({ ok: true, notice: `Проверочное письмо отправлено на ${email} через ${channel}.` })
}

async function handleStats(req: Request) {
  const id = await callerId(req)
  if (!id) return fail('unauthorized', 401)
  if (!(await isAdmin(id))) return fail('forbidden', 403)
  const stats = await rpc<Record<string, unknown>>('auth_mail_stats', {})
  return json({ ok: true, stats: stats ?? {} })
}

function keyHint(key: string): string {
  return key ? `…${key.slice(-6)}` : ''
}

function settingsPayload(config: MailConfig) {
  return {
    senderEmail: config.sender.email,
    senderName: config.sender.name,
    replyTo: config.sender.replyTo,
    apiKeySet: Boolean(config.apiKey),
    apiKeyHint: keyHint(config.apiKey),
    apiKeySource: config.apiKeySource,
    transport: config.transport,
    smtpHost: config.smtpForm.host,
    smtpPort: config.smtpForm.port,
    smtpLogin: config.smtpForm.login,
    smtpPasswordSet: config.smtpForm.passwordSet,
    smtpReady: Boolean(config.smtp),
  }
}

async function handleMailSettings(req: Request) {
  const id = await callerId(req)
  if (!id) return fail('unauthorized', 401)
  if (!(await isAdmin(id))) return fail('forbidden', 403)
  return json({ ok: true, settings: settingsPayload(await loadMailConfig()) })
}

async function handleSaveMailSettings(req: Request, body: Record<string, unknown>) {
  const id = await callerId(req)
  if (!id) return fail('unauthorized', 401)
  if (!(await isAdmin(id))) return fail('forbidden', 403)

  const senderEmail = normalizeEmail(body.senderEmail)
  if (!isValidEmail(senderEmail)) return fail('invalid_email', 400)
  const senderName = String(body.senderName ?? '').trim().slice(0, 60) || ENV_SENDER.name
  const replyTo = String(body.replyTo ?? '').trim()
  if (replyTo && !isValidEmail(replyTo)) return fail('invalid_email', 400)

  const transportRaw = String(body.transport ?? 'auto')
  const transport: Transport = transportRaw === 'api' || transportRaw === 'smtp' ? transportRaw : 'auto'

  const smtpHost = String(body.smtpHost ?? '').trim().replace(/\s+/g, '')
  if (smtpHost && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(smtpHost)) return fail('invalid_smtp_host', 400)
  const smtpPort = Number(body.smtpPort ?? 587) || 587
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) return fail('invalid_smtp_port', 400)
  const smtpLogin = String(body.smtpLogin ?? '').trim().slice(0, 200)

  const row: Record<string, unknown> = {
    id: 1,
    sender_email: senderEmail,
    sender_name: senderName,
    reply_to: replyTo || null,
    transport,
    smtp_host: smtpHost || null,
    smtp_port: smtpPort,
    smtp_login: smtpLogin || null,
    updated_at: new Date().toISOString(),
    updated_by: id,
  }

  // Ключ не пришёл - оставляем прежний. Пустая строка означает «забыть и вернуться к секретам».
  if (body.apiKey !== undefined) {
    const key = String(body.apiKey).trim()
    if (key && (key.length < 40 || !key.startsWith('xkeysib-'))) return fail('invalid_api_key', 400)
    row.brevo_api_key = key || null
  }
  if (body.smtpPassword !== undefined) {
    row.smtp_password = String(body.smtpPassword).trim() || null
  }

  const response = await rest('/auth_mail_settings?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(row),
  })
  if (!response.ok) return fail('server_error', 500)

  return json({ ok: true, settings: settingsPayload(await loadMailConfig()) })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method === 'GET') return json({ ok: true, service: 'auth-mail' })

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return fail('bad_request', 400)
  }

  const action = typeof body.action === 'string' ? body.action : ''
  const ip = clientIp(req)
  const site = siteUrl(req)

  try {
    switch (action) {
      case 'signup':
        return await handleSignup(body, ip, site)
      case 'resend':
        return await handleResend(body, ip, site)
      case 'confirm':
        return await handleConfirm(body)
      case 'reset':
        return await handleReset(body, ip, site)
      case 'reset-password':
        return await handleResetPassword(body)
      case 'test':
        return await handleTest(req, ip, site)
      case 'stats':
        return await handleStats(req)
      case 'mail-settings':
        return await handleMailSettings(req)
      case 'save-mail-settings':
        return await handleSaveMailSettings(req, body)
      default:
        return fail('bad_action', 400)
    }
  } catch (error) {
    console.error('auth-mail failed', action, error instanceof Error ? error.message : error)
    return fail('server_error', 500)
  }
})

