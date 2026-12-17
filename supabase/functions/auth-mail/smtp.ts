// Отправка письма по SMTP напрямую, без сторонних сервисов.
// Нужно, когда в админке выбран способ SMTP: тогда письма идут через
// почтовый сервер (например smtp-relay.brevo.com), а не через API Brevo.

const CRLF = '\r\n'
const TIMEOUT_MS = 15_000

export interface SmtpConfig {
  host: string
  port: number
  login: string
  password: string
}

export interface SmtpMessage {
  from: { email: string; name: string }
  to: string
  replyTo: string
  subject: string
  text: string
  html: string
}

function base64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64Lines(value: string, width = 76): string {
  const encoded = base64(new TextEncoder().encode(value))
  const lines: string[] = []
  for (let i = 0; i < encoded.length; i += width) lines.push(encoded.slice(i, i + width))
  return lines.join(CRLF)
}

/** Заголовок с кириллицей кодируется по RFC 2047, кусками по 45 байт. */
export function encodeHeader(value: string): string {
  if (/^[\x20-\x7E]*$/.test(value)) return value
  const words: string[] = []
  let chunk = ''
  let bytes = 0
  for (const char of value) {
    const size = new TextEncoder().encode(char).length
    if (bytes + size > 45) {
      words.push(`=?UTF-8?B?${base64(new TextEncoder().encode(chunk))}?=`)
      chunk = ''
      bytes = 0
    }
    chunk += char
    bytes += size
  }
  if (chunk) words.push(`=?UTF-8?B?${base64(new TextEncoder().encode(chunk))}?=`)
  return words.join(`${CRLF} `)
}

function addressHeader(name: string, email: string): string {
  const safe = name.replace(/["\\\r\n]/g, '').trim()
  if (!safe) return `<${email}>`
  // Кавычки вокруг имени нужны только для обычного текста: внутрь кодировки они попадать не должны.
  if (/^[\x20-\x7E]*$/.test(safe)) return `"${safe}" <${email}>`
  return `${encodeHeader(safe)} <${email}>`
}

/** Точка в начале строки удваивается, иначе сервер примет её за конец письма. */
export function dotStuff(message: string): string {
  return message.replace(/(^|\r\n)\./g, '$1..')
}

export function buildMime(message: SmtpMessage): string {
  const domain = message.from.email.split('@')[1] ?? 'avizo.by'
  const boundary = `=_avizo_${crypto.randomUUID().replace(/-/g, '')}`
  const unsubscribe = message.replyTo || message.from.email
  const headers = [
    `From: ${addressHeader(message.from.name, message.from.email)}`,
    `To: <${message.to}>`,
    message.replyTo ? `Reply-To: <${message.replyTo}>` : '',
    `Subject: ${encodeHeader(message.subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    `List-Unsubscribe: <mailto:${unsubscribe}?subject=unsubscribe>`,
    'Auto-Submitted: auto-generated',
  ].filter(Boolean)

  return [
    headers.join(CRLF),
    '',
    'Это письмо в формате MIME.',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(message.text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(message.html),
    `--${boundary}--`,
    '',
  ].join(CRLF)
}

async function withTimeout<T>(promise: Promise<T>, onTimeout: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout()
      reject(new Error('smtp timeout'))
    }, TIMEOUT_MS)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

class Session {
  private buffer = new Uint8Array(0)
  private decoder = new TextDecoder()
  private conn: DenoConn

  constructor(conn: DenoConn) {
    this.conn = conn
  }

  swap(conn: DenoConn) {
    this.conn = conn
    this.buffer = new Uint8Array(0)
  }

  private async fill(): Promise<void> {
    const chunk = new Uint8Array(4096)
    const read = this.conn.read(chunk)
    const size = await withTimeout(read, () => this.conn.close())
    if (size === null) throw new Error('smtp closed')
    const merged = new Uint8Array(this.buffer.length + size)
    merged.set(this.buffer)
    merged.set(chunk.subarray(0, size), this.buffer.length)
    this.buffer = merged
  }

  private takeLine(): string | null {
    const index = this.buffer.indexOf(0x0a)
    if (index < 0) return null
    const line = this.decoder.decode(this.buffer.subarray(0, index)).replace(/\r$/, '')
    this.buffer = this.buffer.subarray(index + 1)
    return line
  }

  async readResponse(): Promise<{ code: number; text: string }> {
    let text = ''
    for (;;) {
      let line = this.takeLine()
      while (line === null) {
        await this.fill()
        line = this.takeLine()
      }
      text += `${line}\n`
      if (line.length < 4 || line[3] !== '-') return { code: Number(line.slice(0, 3)), text }
    }
  }

  async write(payload: string): Promise<void> {
    const bytes = new TextEncoder().encode(payload)
    let offset = 0
    while (offset < bytes.length) {
      const chunk = bytes.subarray(offset)
      const written = await withTimeout(this.conn.write(chunk), () => this.conn.close())
      if (!written) throw new Error('smtp write failed')
      offset += written
    }
  }

  async command(line: string, expected: number[]): Promise<string> {
    await this.write(line + CRLF)
    const response = await this.readResponse()
    if (!expected.includes(response.code)) {
      const line = response.text.trim().split('\n').pop() ?? ''
      const reply = line.replace(new RegExp(`^${response.code}\\s*`), '')
      const error = new Error(`smtp ${response.code}: ${reply}`) as Error & { code?: number; reply?: string }
      error.code = response.code
      error.reply = reply
      throw error
    }
    return response.text
  }
}

export function isSmtpReady(config: SmtpConfig | null): config is SmtpConfig {
  return Boolean(config?.host && config.login && config.password && config.port > 0)
}

export type SmtpResult = { error: string; detail: string } | null

/** null значит «письмо ушло», иначе код ошибки и ответ сервера для журнала. */
export async function sendSmtp(config: SmtpConfig, message: SmtpMessage): Promise<SmtpResult> {
  let conn: DenoConn
  try {
    conn =
      config.port === 465
        ? await Deno.connectTls({ hostname: config.host, port: config.port })
        : await Deno.connect({ hostname: config.host, port: config.port })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { error: 'smtp_unreachable', detail: `connect: ${reason}`.slice(0, 200) }
  }

  const session = new Session(conn)
  try {
    await session.readResponse()
    let capabilities = await session.command('EHLO avizo.by', [250])

    if (config.port !== 465) {
      // Без шифрования пароль ушёл бы открытым текстом: лучше отказаться, чем светить его.
      if (!/\bSTARTTLS\b/i.test(capabilities)) {
        return { error: 'smtp_no_tls', detail: 'сервер не предложил STARTTLS' }
      }
      await session.command('STARTTLS', [220])
      conn = await Deno.startTls(conn, { hostname: config.host })
      session.swap(conn)
      capabilities = await session.command('EHLO avizo.by', [250])
    }

    const plain = base64(new TextEncoder().encode(`\u0000${config.login}\u0000${config.password}`))
    try {
      await session.command(`AUTH PLAIN ${plain}`, [235])
    } catch (error) {
      if ((error as { code?: number }).code !== 504 && (error as { code?: number }).code !== 500) throw error
      await session.command('AUTH LOGIN', [334])
      await session.command(base64(new TextEncoder().encode(config.login)), [334])
      await session.command(base64(new TextEncoder().encode(config.password)), [235])
    }

    await session.command(`MAIL FROM:<${message.from.email}>`, [250])
    await session.command(`RCPT TO:<${message.to}>`, [250, 251])
    await session.command('DATA', [354])
    await session.write(`${dotStuff(buildMime(message))}${CRLF}.${CRLF}`)
    const done = await session.readResponse()
    if (done.code !== 250) throw new Error(`smtp ${done.code}`)
    await session.command('QUIT', [221]).catch(() => undefined)
    return null
  } catch (error) {
    const code = (error as { code?: number }).code
    const reply = (error as { reply?: string }).reply ?? (error instanceof Error ? error.message : String(error))
    const detail = `${code ?? '-'}: ${reply}`.slice(0, 200)
    if (code === 535 || code === 534) return { error: 'smtp_auth', detail }
    return { error: code ? 'smtp_rejected' : 'smtp_failed', detail }
  } finally {
    try {
      conn.close()
    } catch {
      // соединение уже закрыто сервером
    }
  }
}
