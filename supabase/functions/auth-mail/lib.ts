// Чистые помощники для функции auth-mail: проверка почты, токены и тексты писем.
// Здесь нет обращений к Deno, поэтому файл можно проверять обычным node --test.

export const TOKEN_MINUTES = 30
export const CODE_LENGTH = 6

/** Одноразовые почтовые сервисы: на них не тратим лимит Brevo и не портим репутацию домена. */
const DISPOSABLE_DOMAINS = [
  '10minutemail.com',
  '20minutemail.com',
  'anonbox.net',
  'burnermail.io',
  'discard.email',
  'dispostable.com',
  'dropmail.me',
  'emailondeck.com',
  'fakeinbox.com',
  'getnada.com',
  'grr.la',
  'guerrillamail.com',
  'guerrillamailblock.com',
  'inboxkitten.com',
  'luxusmail.org',
  'mailcatch.com',
  'maildrop.cc',
  'mailinator.com',
  'mailnesia.com',
  'mailsac.com',
  'mintemail.com',
  'mohmal.com',
  'moakt.com',
  'mytemp.email',
  'sharklasers.com',
  'spam4.me',
  'spamgourmet.com',
  'temp-mail.org',
  'tempail.com',
  'tempmail.dev',
  'tempmailo.com',
  'tempr.email',
  'throwawaymail.com',
  'trashmail.com',
  'yopmail.com',
  'yopmail.net',
]

export function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function isValidEmail(value: unknown): boolean {
  const email = normalizeEmail(value)
  if (email.length < 5 || email.length > 254) return false
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) return false
  if (email.includes('..')) return false
  const domain = email.split('@')[1] ?? ''
  const tld = domain.split('.').pop() ?? ''
  return tld.length >= 2 && !domain.startsWith('-') && !domain.includes('-.')
}

export function isDisposableEmail(value: unknown): boolean {
  const email = normalizeEmail(value)
  const domain = email.split('@')[1] ?? ''
  if (!domain) return false
  return DISPOSABLE_DOMAINS.some((blocked) => domain === blocked || domain.endsWith(`.${blocked}`))
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 32 случайных байта: перебор невозможен, в базе лежит только хеш. */
export function randomToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Шестизначный код для ручного ввода, когда почта открыта на другом устройстве. */
export function randomCode(): string {
  const bytes = new Uint32Array(1)
  crypto.getRandomValues(bytes)
  return String(bytes[0] % 10 ** CODE_LENGTH).padStart(CODE_LENGTH, '0')
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return toHex(digest)
}

/** Код живёт вместе с токеном, но хешируется отдельно: у кода мало вариантов. */
export async function hashCode(email: string, code: string): Promise<string> {
  return sha256Hex(`${normalizeEmail(email)}:${code}`)
}

export type MailKind = 'signup' | 'reset'

export function actionUrl(siteUrl: string, kind: MailKind, token: string): string {
  const base = siteUrl.replace(/[?#].*$/, '').replace(/\/+$/, '')
  const param = kind === 'signup' ? 'confirm' : 'reset'
  return `${base}/?${param}=${encodeURIComponent(token)}`
}

export interface MailParts {
  subject: string
  html: string
  text: string
}

interface MailOptions {
  senderName: string
  siteUrl: string
  token: string
  code: string
  minutes?: number
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function layout(options: {
  senderName: string
  siteUrl: string
  title: string
  intro: string
  button: string
  link: string
  code: string
  minutes: number
  footer: string
}): string {
  const name = escapeHtml(options.senderName)
  const link = escapeHtml(options.link)
  const site = escapeHtml(options.siteUrl)
  return `<!doctype html>
<html lang="ru">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(options.title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px 24px">
    <tr><td>
      <p style="margin:0 0 4px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#64748b">${name}</p>
      <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3">${escapeHtml(options.title)}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155">${escapeHtml(options.intro)}</p>
      <p style="margin:0 0 20px">
        <a href="${link}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#2563eb;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none">${escapeHtml(options.button)}</a>
      </p>
      <p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#334155">Если кнопка не открывается, скопируйте адрес:</p>
      <p style="margin:0 0 20px;font-size:12px;line-height:1.6;word-break:break-all;color:#2563eb">${link}</p>
      <p style="margin:0 0 6px;font-size:13px;line-height:1.6;color:#334155">Код для ввода на сайте:</p>
      <p style="margin:0 0 20px;font-size:24px;font-weight:700;letter-spacing:0.28em;color:#0f172a">${escapeHtml(options.code)}</p>
      <p style="margin:0 0 16px;padding:10px 12px;border-radius:10px;background:#f8fafc;font-size:12px;line-height:1.6;color:#475569">
        Ссылка и код действуют ${options.minutes} минут и подходят только один раз.
      </p>
      <p style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#475569">${escapeHtml(options.footer)}</p>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8">Письмо отправлено с сайта <a href="${site}" style="color:#64748b">${site}</a>. Отвечать на него не нужно.</p>
    </td></tr>
  </table>
</body>
</html>`
}

export function signupMail(options: MailOptions): MailParts {
  const minutes = options.minutes ?? TOKEN_MINUTES
  const link = actionUrl(options.siteUrl, 'signup', options.token)
  return {
    subject: `Код подтверждения ${options.senderName}: ${options.code}`,
    html: layout({
      senderName: options.senderName,
      siteUrl: options.siteUrl,
      title: 'Подтвердите почту',
      intro: 'Вы регистрировались на сайте. Нажмите кнопку ниже, чтобы включить аккаунт. Если регистрация была не от вас, просто удалите это письмо.',
      button: 'Подтвердить почту',
      link,
      code: options.code,
      minutes,
      footer: 'Аккаунт без подтверждения не активируется. После подтверждения войдите на сайт со своим паролем.',
    }),
    text: [
      `${options.senderName}: подтверждение почты`,
      '',
      'Вы регистрировались на сайте. Откройте ссылку, чтобы включить аккаунт:',
      link,
      '',
      `Код для ввода на сайте: ${options.code}`,
      '',
      `Ссылка и код действуют ${minutes} минут и подходят только один раз.`,
      'Если регистрация была не от вас, удалите это письмо.',
      '',
      `Письмо отправлено с сайта ${options.siteUrl}. Отвечать на него не нужно.`,
    ].join('\n'),
  }
}

export function resetMail(options: MailOptions): MailParts {
  const minutes = options.minutes ?? TOKEN_MINUTES
  const link = actionUrl(options.siteUrl, 'reset', options.token)
  return {
    subject: `Новый пароль ${options.senderName}: ${options.code}`,
    html: layout({
      senderName: options.senderName,
      siteUrl: options.siteUrl,
      title: 'Сброс пароля',
      intro: 'Вы просили сменить пароль на сайте. Нажмите кнопку ниже и придумайте новый пароль. Если это были не вы, ничего не делайте: пароль останется прежним.',
      button: 'Задать новый пароль',
      link,
      code: options.code,
      minutes,
      footer: 'Пароль меняется только после того, как вы введёте новый. Старый пароль продолжает работать до этого момента.',
    }),
    text: [
      `${options.senderName}: сброс пароля`,
      '',
      'Вы просили сменить пароль на сайте. Откройте ссылку и придумайте новый пароль:',
      link,
      '',
      `Код для ввода на сайте: ${options.code}`,
      '',
      `Ссылка и код действуют ${minutes} минут и подходят только один раз.`,
      'Если это были не вы, ничего не делайте: пароль останется прежним.',
      '',
      `Письмо отправлено с сайта ${options.siteUrl}. Отвечать на него не нужно.`,
    ].join('\n'),
  }
}

/** Код ошибки для ответа сайту: фронтенд превращает его в понятный текст. */
export function brevoErrorMessage(status: number, body: string): string {
  if (status === 429) return 'brevo_rate'
  if (status === 401 || status === 403) return 'brevo_auth'
  if (status >= 500) return 'brevo_down'
  if (status === 400) {
    const lower = body.toLowerCase()
    if (lower.includes('sender') || lower.includes('from')) return 'brevo_sender'
    return 'brevo_rejected'
  }
  return 'brevo_error'
}
