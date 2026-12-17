import { getSupabase } from './supabase'

/** Понятные тексты для кодов, которые возвращает функция auth-mail. */
const MESSAGES: Record<string, string> = {
  invalid_email: 'Проверьте адрес почты: похоже, в нём опечатка.',
  invalid_api_key: 'Ключ Brevo выглядит не так. Он начинается на xkeysib- и длинный, около 80 символов.',
  invalid_smtp_host: 'Адрес SMTP-сервера выглядит не так. Пример: smtp-relay.brevo.com',
  invalid_smtp_port: 'Порт SMTP должен быть числом от 1 до 65535. Обычно 465 или 587.',
  settings_failed: 'Не удалось сохранить настройки. Попробуйте ещё раз.',
  disposable_email: 'Одноразовые почтовые ящики не подходят. Укажите обычную почту, например на mail.ru или gmail.com.',
  weak_password: 'Пароль должен быть не короче 6 символов.',
  captcha_failed: 'Не удалось проверить, что вы не робот. Обновите страницу и попробуйте снова.',
  too_soon: 'Письмо уже отправлено. Повторить можно через минуту.',
  email_limit: 'На этот адрес отправлено слишком много писем. Попробуйте через час.',
  ip_limit: 'Слишком много запросов с вашего адреса. Попробуйте через час.',
  global_limit: 'Дневной лимит писем исчерпан. Попробуйте завтра.',
  email_exists: 'Такая почта уже зарегистрирована. Войдите в аккаунт или восстановите пароль.',
  already_confirmed: 'Почта уже подтверждена. Просто войдите в аккаунт.',
  code_invalid: 'Код не подошёл. Проверьте цифры из письма.',
  too_many_attempts: 'Слишком много попыток ввода кода. Запросите новое письмо.',
  link_expired: 'Ссылка устарела или уже использована. Запросите новую.',
  brevo_rate: 'Сервис писем перегружен. Попробуйте запросить письмо через пару минут.',
  mail_unavailable: 'Почта временно недоступна. Попробуйте через пару минут.',
  brevo_auth: 'Отправка писем не настроена: проверьте ключ Brevo в секретах сервера.',
  brevo_ip: 'Brevo не пускает отправку с адреса сервера. В Brevo откройте Безопасность и отключите ограничение по IP-адресам.',
  brevo_sender: 'Отправка писем не настроена: адрес отправителя не подтверждён в Brevo.',
  brevo_down: 'Сервис писем временно недоступен. Попробуйте позже.',
  brevo_rejected: 'Письмо не отправилось. Попробуйте позже.',
  brevo_unreachable: 'Нет связи с сервисом писем. Попробуйте позже.',
  mail_not_configured: 'Отправка писем ещё не настроена на сервере.',
  signup_failed: 'Не удалось создать аккаунт. Попробуйте ещё раз.',
  confirm_failed: 'Не удалось подтвердить почту. Попробуйте ещё раз.',
  reset_failed: 'Не удалось сменить пароль. Попробуйте ещё раз.',
  unauthorized: 'Нужно войти в аккаунт администратора.',
  forbidden: 'Нет прав на это действие.',
  server_error: 'Что-то сломалось на сервере. Попробуйте позже.',
  bad_request: 'Не понял запрос. Обновите страницу и попробуйте снова.',
  network: 'Нет связи с сервером. Проверьте интернет и попробуйте снова.',
  smtp_unreachable: 'Не удалось подключиться к SMTP-серверу. Проверьте адрес сервера и порт.',
  smtp_auth: 'SMTP-сервер не принял логин или пароль. Скопируйте SMTP-ключ из Brevo ещё раз.',
  smtp_rejected: 'SMTP-сервер отклонил отправку.',
  smtp_failed: 'SMTP-сервер не ответил вовремя. Попробуйте ещё раз.',
  smtp_no_tls: 'SMTP-сервер не поддерживает шифрование. Пароль отправлять нельзя, используйте порт 465 или 587.',
}

export class MailRequestError extends Error {
  code: string
  detail?: string

  constructor(code: string, detail?: string) {
    const base = MESSAGES[code] ?? MESSAGES.network
    super(detail ? `${base} Ответ сервера: ${detail}` : base)
    this.name = 'MailRequestError'
    this.code = code
    this.detail = detail
  }
}

export function mailErrorMessage(error: unknown): string {
  if (error instanceof MailRequestError) return error.message
  return error instanceof Error && error.message ? error.message : MESSAGES.network
}

/** Функция auth-mail ещё не задеплоена или недоступна: тогда письма шлёт Supabase. */
export function isMailFunctionMissing(error: unknown): boolean {
  return error instanceof MailRequestError && ['mail_not_configured', 'network'].includes(error.code)
}

async function readFailure(error: unknown): Promise<{ code: string; detail?: string }> {
  const context = (error as { context?: Response }).context
  // Статус важнее тела: 404 значит «функция не задеплоена», 429 - «слишком часто».
  if (context?.status === 404) return { code: 'mail_not_configured' }
  if (context?.status === 429) return { code: 'too_soon' }
  if (context?.status === 401 || context?.status === 403) return { code: 'unauthorized' }
  if (context && typeof context.clone === 'function') {
    try {
      const body = (await context.clone().json()) as { error?: string; detail?: string }
      if (body?.error) return { code: String(body.error), detail: body.detail ? String(body.detail) : undefined }
    } catch {
      // тело не JSON: смотрим текст ошибки ниже
    }
  }
  const message = error instanceof Error ? error.message : ''
  if (/\b404\b/.test(message)) return { code: 'mail_not_configured' }
  if (/\b429\b/.test(message)) return { code: 'too_soon' }
  if (/\b401\b|\b403\b/.test(message)) return { code: 'unauthorized' }
  return { code: 'network' }
}

interface InvokeOptions {
  /** Для служебных вызовов: без авторизации функция ответит 401. */
  authorized?: boolean
}

async function invoke<T>(body: Record<string, unknown>, options: InvokeOptions = {}): Promise<T> {
  const sb = getSupabase()
  if (options.authorized) {
    const { data } = await sb.auth.getSession()
    if (!data.session) throw new MailRequestError('unauthorized')
  }
  const { data, error } = await sb.functions.invoke('auth-mail', { body })
  if (error) {
    const failure = await readFailure(error)
    throw new MailRequestError(failure.code, failure.detail)
  }
  if (data && typeof data === 'object' && (data as { ok?: boolean }).ok === false) {
    throw new MailRequestError(String((data as { error?: string }).error ?? 'server_error'))
  }
  return data as T
}

/** Регистрация: аккаунт создаётся на сервере, письмо с кодом уходит через Brevo. */
export async function sendSignupLetter(input: { email: string; password: string; captchaToken?: string | null }) {
  const data = await invoke<{ notice?: string }>({
    action: 'signup',
    email: input.email.trim(),
    password: input.password,
    captchaToken: input.captchaToken ?? undefined,
  })
  return data.notice ?? 'Письмо с кодом отправлено. Проверьте почту.'
}

export async function resendSignupLetter(input: { email: string; captchaToken?: string | null }) {
  const data = await invoke<{ notice?: string }>({
    action: 'resend',
    email: input.email.trim(),
    captchaToken: input.captchaToken ?? undefined,
  })
  return data.notice ?? 'Письмо отправлено повторно.'
}

export async function confirmSignup(input: { token?: string; email?: string; code?: string }) {
  await invoke({ action: 'confirm', ...input })
}

export async function sendResetLetter(input: { email: string; captchaToken?: string | null }) {
  const data = await invoke<{ notice?: string }>({
    action: 'reset',
    email: input.email.trim(),
    captchaToken: input.captchaToken ?? undefined,
  })
  return data.notice ?? 'Если почта зарегистрирована, письмо уже отправлено.'
}

export async function resetPasswordWithToken(input: { token: string; password: string }) {
  await invoke({ action: 'reset-password', token: input.token, password: input.password })
}

export interface MailLogRow {
  email: string
  kind: string
  status: string
  detail: string | null
  created_at: string
}

export interface MailStats {
  sent: number
  errors: number
  blocked: number
  last: MailLogRow[]
}

export async function sendTestLetter() {
  const data = await invoke<{ notice?: string }>({ action: 'test' }, { authorized: true })
  return data.notice ?? 'Проверочное письмо отправлено.'
}

export interface MailSettings {
  senderEmail: string
  senderName: string
  replyTo: string
  apiKeySet: boolean
  apiKeyHint: string
  apiKeySource: 'admin' | 'secret' | 'none'
  transport: 'auto' | 'api' | 'smtp'
  smtpHost: string
  smtpPort: number
  smtpLogin: string
  smtpPasswordSet: boolean
  smtpReady: boolean
}

export interface MailSettingsInput {
  senderEmail: string
  senderName: string
  replyTo: string
  transport: 'auto' | 'api' | 'smtp'
  smtpHost: string
  smtpPort: number
  smtpLogin: string
  /** Не передан - ключ остаётся прежним. Пустая строка стирает его. */
  apiKey?: string
  /** Не передан - пароль остаётся прежним. Пустая строка стирает его. */
  smtpPassword?: string
}

function readSettings(raw?: Partial<MailSettings>): MailSettings {
  const transport = raw?.transport === 'api' || raw?.transport === 'smtp' ? raw.transport : 'auto'
  return {
    senderEmail: String(raw?.senderEmail ?? ''),
    senderName: String(raw?.senderName ?? ''),
    replyTo: String(raw?.replyTo ?? ''),
    apiKeySet: Boolean(raw?.apiKeySet),
    apiKeyHint: String(raw?.apiKeyHint ?? ''),
    apiKeySource: raw?.apiKeySource === 'admin' || raw?.apiKeySource === 'secret' ? raw.apiKeySource : 'none',
    transport,
    smtpHost: String(raw?.smtpHost ?? ''),
    smtpPort: Number(raw?.smtpPort ?? 587) || 587,
    smtpLogin: String(raw?.smtpLogin ?? ''),
    smtpPasswordSet: Boolean(raw?.smtpPasswordSet),
    smtpReady: Boolean(raw?.smtpReady),
  }
}

/** Настройки почты: отправитель, способ отправки, ключи. Сами ключи сервер не отдаёт. */
export async function fetchMailSettings(): Promise<MailSettings> {
  const data = await invoke<{ settings?: Partial<MailSettings> }>(
    { action: 'mail-settings' },
    { authorized: true },
  )
  return readSettings(data.settings)
}

export async function saveMailSettings(input: MailSettingsInput): Promise<string> {
  const data = await invoke<{ settings?: Partial<MailSettings> }>(
    {
      action: 'save-mail-settings',
      senderEmail: input.senderEmail.trim(),
      senderName: input.senderName.trim(),
      replyTo: input.replyTo.trim(),
      transport: input.transport,
      smtpHost: input.smtpHost.trim(),
      smtpPort: input.smtpPort,
      smtpLogin: input.smtpLogin.trim(),
      ...(input.apiKey === undefined ? {} : { apiKey: input.apiKey.trim() }),
      ...(input.smtpPassword === undefined ? {} : { smtpPassword: input.smtpPassword.trim() }),
    },
    { authorized: true },
  )
  const saved = readSettings(data.settings)
  return saved.senderEmail ? `Сохранено: ${saved.senderEmail}` : 'Сохранено.'
}

export async function fetchMailStats(): Promise<MailStats> {
  const data = await invoke<{ stats?: Partial<MailStats> }>({ action: 'stats' }, { authorized: true })
  const stats = data.stats ?? {}
  return {
    sent: Number(stats.sent ?? 0),
    errors: Number(stats.errors ?? 0),
    blocked: Number(stats.blocked ?? 0),
    last: Array.isArray(stats.last) ? stats.last : [],
  }
}
