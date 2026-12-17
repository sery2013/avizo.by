import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy, Database, Loader2, Mail, Save, Send } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { Select } from '../../components/Select'
import { SUPABASE_URL } from '../../lib/supabase'
import {
  fetchMailSettings,
  fetchMailStats,
  mailErrorMessage,
  saveMailSettings,
  sendTestLetter,
  type MailSettings,
  type MailStats,
} from '../../lib/authMail'
import MIGRATION_SQL from '../../../db/migrations/20261223_auth_mail.sql?raw'
import MIGRATION_SENDER_SQL from '../../../db/migrations/20261224_auth_mail_sender.sql?raw'
import MIGRATION_KEY_SQL from '../../../db/migrations/20261225_auth_mail_brevo_key.sql?raw'
import MIGRATION_SMTP_SQL from '../../../db/migrations/20261226_auth_mail_smtp.sql?raw'

const SETUP_SQL = [
  MIGRATION_SQL,
  MIGRATION_SENDER_SQL,
  MIGRATION_KEY_SQL,
  MIGRATION_SMTP_SQL,
]
  .map((part) => part.trimEnd())
  .join('\n\n')

const PROJECT_REF = SUPABASE_URL.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] ?? ''
const FUNCTIONS_PAGE = PROJECT_REF
  ? `https://supabase.com/dashboard/project/${PROJECT_REF}/functions`
  : 'https://supabase.com/dashboard'
const SECRETS_PAGE = PROJECT_REF
  ? `https://supabase.com/dashboard/project/${PROJECT_REF}/settings/functions`
  : 'https://supabase.com/dashboard'
const SQL_PAGE = PROJECT_REF
  ? `https://supabase.com/dashboard/project/${PROJECT_REF}/sql/new`
  : 'https://supabase.com/dashboard'
const BREVO_DOMAIN_PAGE = 'https://app.brevo.com/senders/domain/list'

// Черновик формы: на телефоне браузер выгружает вкладку, когда уходишь
// копировать данные, и без черновика всё введённое пропадает.
const DRAFT_KEY = 'avizo.mailDraft.v1'

type MailDraft = {
  senderEmail: string
  senderName: string
  replyTo: string
  transport: MailSettings['transport']
  smtpHost: string
  smtpPort: number
  smtpLogin: string
  apiKey: string
  smtpPassword: string
  scrollY: number
}

function readDraft(): MailDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<MailDraft>
    const transport = value.transport === 'api' || value.transport === 'smtp' ? value.transport : 'auto'
    return {
      senderEmail: String(value.senderEmail ?? ''),
      senderName: String(value.senderName ?? ''),
      replyTo: String(value.replyTo ?? ''),
      transport,
      smtpHost: String(value.smtpHost ?? ''),
      smtpPort: Number(value.smtpPort ?? 587) || 587,
      smtpLogin: String(value.smtpLogin ?? ''),
      apiKey: String(value.apiKey ?? ''),
      smtpPassword: String(value.smtpPassword ?? ''),
      scrollY: Number(value.scrollY ?? 0) || 0,
    }
  } catch {
    return null
  }
}

function writeDraft(draft: MailDraft | null) {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    else localStorage.removeItem(DRAFT_KEY)
  } catch {
    // приватный режим: черновик просто не сохранится
  }
}

const SECRETS = [
  { name: 'BREVO_API_KEY', hint: 'ключ v3 из Brevo, раздел SMTP и API, вкладка API Keys' },
  { name: 'BREVO_SENDER_EMAIL', hint: 'запасной адрес: работает, пока в админке поле пустое' },
  { name: 'BREVO_SENDER_NAME', hint: 'запасная подпись в письме' },
  { name: 'MAIL_REPLY_TO', hint: 'запасной адрес для ответов' },
  { name: 'SITE_URL', hint: 'https://avizo.by, чтобы ссылки в письмах вели на сайт' },
  { name: 'TURNSTILE_SECRET', hint: 'необязательно: секретный ключ Turnstile для формы' },
]

function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    } catch {
      // буфер обмена может быть закрыт: тогда человек скопирует вручную
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5">
      <span className="w-[150px] shrink-0 font-mono text-[13px] font-semibold text-slate-600">{label}</span>
      <span className="flex-1 text-[13px] leading-relaxed text-slate-500">{value}</span>
      <button
        type="button"
        onClick={() => void copy()}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white text-slate-500 ring-1 ring-slate-200"
        aria-label={`Скопировать ${label}`}
      >
        {done ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
      </button>
    </div>
  )
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function MailAdmin() {
  const { show } = useToast()
  const [stats, setStats] = useState<MailStats | null>(null)
  const [draft] = useState(() => readDraft())
  const [settings, setSettings] = useState<MailSettings>({
    senderEmail: draft?.senderEmail ?? '',
    senderName: draft?.senderName ?? '',
    replyTo: draft?.replyTo ?? '',
    apiKeySet: false,
    apiKeyHint: '',
    apiKeySource: 'none',
    transport: draft?.transport ?? 'auto',
    smtpHost: draft?.smtpHost ?? '',
    smtpPort: draft?.smtpPort ?? 587,
    smtpLogin: draft?.smtpLogin ?? '',
    smtpPasswordSet: false,
    smtpReady: false,
  })
  const draftRef = useRef<MailDraft | null>(draft)
  const scrollRef = useRef(draft?.scrollY ?? 0)
  const [apiKeyInput, setApiKeyInput] = useState(draft?.apiKey ?? '')
  const [smtpPasswordInput, setSmtpPasswordInput] = useState(draft?.smtpPassword ?? '')
  const [loading, setLoading] = useState(true)
  const [testing, setTesting] = useState(false)
  const [savingSender, setSavingSender] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [nextStats, nextSender] = await Promise.all([fetchMailStats(), fetchMailSettings().catch(() => null)])
      setStats(nextStats)
      const pending = draftRef.current
      if (nextSender) {
        setSettings(
          pending
            ? {
                ...nextSender,
                senderEmail: pending.senderEmail || nextSender.senderEmail,
                senderName: pending.senderName || nextSender.senderName,
                replyTo: pending.replyTo || nextSender.replyTo,
                transport: pending.transport,
                smtpHost: pending.smtpHost || nextSender.smtpHost,
                smtpPort: pending.smtpPort || nextSender.smtpPort,
                smtpLogin: pending.smtpLogin || nextSender.smtpLogin,
              }
            : nextSender,
        )
      }
    } catch (error) {
      setStats(null)
      show(mailErrorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [show])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onScroll = () => {
      scrollRef.current = window.scrollY
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const next: MailDraft = {
      senderEmail: settings.senderEmail,
      senderName: settings.senderName,
      replyTo: settings.replyTo,
      transport: settings.transport,
      smtpHost: settings.smtpHost,
      smtpPort: settings.smtpPort,
      smtpLogin: settings.smtpLogin,
      apiKey: apiKeyInput,
      smtpPassword: smtpPasswordInput,
      scrollY: scrollRef.current,
    }
    draftRef.current = next
    writeDraft(next)
  }, [settings, apiKeyInput, smtpPasswordInput])

  const restored = useRef(false)
  useEffect(() => {
    if (loading || restored.current) return
    restored.current = true
    const top = draftRef.current?.scrollY ?? 0
    if (top > 40) window.scrollTo({ top })
  }, [loading])

  const test = async () => {
    setTesting(true)
    try {
      show(await sendTestLetter(), 'success')
      await load()
    } catch (error) {
      show(mailErrorMessage(error), 'error')
    } finally {
      setTesting(false)
    }
  }

  const save = async (apiKey?: string) => {
    setSavingSender(true)
    try {
      show(
        await saveMailSettings({
          senderEmail: settings.senderEmail,
          senderName: settings.senderName,
          replyTo: settings.replyTo,
          transport: settings.transport,
          smtpHost: settings.smtpHost,
          smtpPort: settings.smtpPort,
          smtpLogin: settings.smtpLogin,
          ...(apiKey === undefined ? (apiKeyInput.trim() ? { apiKey: apiKeyInput } : {}) : { apiKey }),
          ...(smtpPasswordInput.trim() ? { smtpPassword: smtpPasswordInput } : {}),
        }),
        'success',
      )
      setApiKeyInput('')
      setSmtpPasswordInput('')
      draftRef.current = null
      writeDraft(null)
      await load()
    } catch (error) {
      show(mailErrorMessage(error), 'error')
    } finally {
      setSavingSender(false)
    }
  }

  return (
    <div className="space-y-3">
      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-slate-900">
          <Mail size={16} className="text-brand-600" />
          Письма сайта
        </h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Сайт отправляет ровно два письма: подтверждение почты при регистрации и ссылку для сброса пароля. Рассылок
          и уведомлений нет. Письма собирает и отправляет функция auth-mail через REST API Brevo, ключ хранится в
          секретах Supabase и на сайт не попадает.
        </p>
        <ul className="mt-2 space-y-1 text-[13.5px] leading-relaxed text-slate-600">
          <li>Ссылка и код действуют 30 минут и подходят один раз.</li>
          <li>Повторная отправка: не чаще раза в 60 секунд, до 5 писем в час на адрес.</li>
          <li>Одноразовые почты вроде mailinator отклоняются.</li>
          <li>При ошибке Brevo человек видит понятный текст, а не техническую ошибку.</li>
        </ul>
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-bold text-slate-900">За сутки</h2>
          <button
            type="button"
            onClick={() => void load()}
            className="text-[13.5px] font-semibold text-brand-600 transition hover:text-brand-700"
          >
            Обновить
          </button>
        </div>
        {loading ? (
          <p className="mt-2 flex items-center gap-2 text-[14px] text-slate-500">
            <Loader2 size={14} className="animate-spin" /> Считаем…
          </p>
        ) : stats ? (
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-emerald-50 px-3 py-2">
              <p className="text-[20px] font-extrabold text-emerald-700">{stats.sent}</p>
              <p className="text-[13px] font-semibold text-emerald-700">отправлено</p>
            </div>
            <div className="rounded-xl bg-amber-50 px-3 py-2">
              <p className="text-[20px] font-extrabold text-amber-700">{stats.blocked}</p>
              <p className="text-[13px] font-semibold text-amber-700">по лимиту</p>
            </div>
            <div className="rounded-xl bg-rose-50 px-3 py-2">
              <p className="text-[20px] font-extrabold text-rose-700">{stats.errors}</p>
              <p className="text-[13px] font-semibold text-rose-700">ошибок</p>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-500">
            Данных нет. Скорее всего функция ещё не задеплоена или миграция не применена.
          </p>
        )}

        {stats && stats.last.length > 0 && (
          <div className="mt-3 space-y-1">
            {stats.last.map((row, index) => (
              <div
                key={`${row.created_at}-${index}`}
                className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[13px]"
              >
                <span className="w-[84px] shrink-0 text-slate-400">{formatDate(row.created_at)}</span>
                <span className="min-w-0 flex-1 truncate text-slate-700">{row.email}</span>
                <span className="shrink-0 text-slate-500">{row.kind === 'signup' ? 'регистрация' : 'пароль'}</span>
                <span
                  className={
                    row.status === 'sent'
                      ? 'shrink-0 font-semibold text-emerald-600'
                      : row.status === 'blocked'
                        ? 'shrink-0 font-semibold text-amber-600'
                        : 'shrink-0 font-semibold text-rose-600'
                  }
                >
                  {row.status === 'sent' ? 'ок' : row.status === 'blocked' ? 'лимит' : 'ошибка'}
                </span>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => void test()}
          disabled={testing}
          className="btn-primary mt-3 px-4 disabled:opacity-60"
        >
          {testing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          Отправить проверочное письмо мне
        </button>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
          Письмо идёт по шаблону сброса пароля на почту администратора. Так видно, что ключ Brevo и адрес отправителя
          верные.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="text-[16px] font-bold text-slate-900">Способ отправки</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Письма можно отправлять через API Brevo или через обычный SMTP. Если выбранный способ не сработает, сайт
          попробует второй, чтобы письмо не потерялось.
        </p>

        <div className="mt-2.5 block">
          <span className="text-[13px] font-semibold text-slate-600">Способ</span>
          <Select
            className="field mt-1"
            value={settings.transport}
            onChange={(transport) =>
              setSettings({ ...settings, transport: transport as MailSettings['transport'] })
            }
            options={[
              { value: 'auto', label: 'Авто: сначала API, потом SMTP' },
              { value: 'api', label: 'Только API Brevo' },
              { value: 'smtp', label: 'SMTP, с запасным API' },
            ]}
          />
        </div>

        <h3 className="mt-3 text-[14px] font-bold text-slate-800">API Brevo</h3>
        <label className="mt-1 block">
          <span className="text-[13px] font-semibold text-slate-600">Ключ API v3</span>
          <input
            className="field mt-1"
            type="password"
            value={apiKeyInput}
            onChange={(event) => setApiKeyInput(event.target.value)}
            placeholder={settings.apiKeySet ? 'Ключ сохранён, оставьте пустым' : 'xkeysib-…'}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
          {settings.apiKeySource === 'admin'
            ? `Ключ сохранён в админке, заканчивается на ${settings.apiKeyHint}. Поле выше оставьте пустым, чтобы не менять.`
            : settings.apiKeySource === 'secret'
              ? `Ключ берётся из секретов Supabase, заканчивается на ${settings.apiKeyHint}. Ключ, вписанный здесь, главнее.`
              : 'Ключ не задан. Вставьте ключ из Brevo, раздел SMTP и API, вкладка API Keys.'}
        </p>

        <h3 className="mt-3 text-[14px] font-bold text-slate-800">SMTP</h3>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <label className="col-span-2 block">
            <span className="text-[13px] font-semibold text-slate-600">Сервер</span>
            <input
              className="field mt-1"
              value={settings.smtpHost}
              onChange={(event) => setSettings({ ...settings, smtpHost: event.target.value })}
              placeholder="smtp-relay.brevo.com"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-semibold text-slate-600">Порт</span>
            <input
              className="field mt-1"
              inputMode="numeric"
              value={settings.smtpPort || ''}
              onChange={(event) =>
                setSettings({ ...settings, smtpPort: Number(event.target.value.replace(/\D/g, '')) || 0 })
              }
              placeholder="587"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-semibold text-slate-600">Логин</span>
            <input
              className="field mt-1"
              value={settings.smtpLogin}
              onChange={(event) => setSettings({ ...settings, smtpLogin: event.target.value })}
              placeholder="логин из Brevo"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="col-span-2 block">
            <span className="text-[13px] font-semibold text-slate-600">Пароль или SMTP-ключ</span>
            <input
              className="field mt-1"
              type="password"
              value={smtpPasswordInput}
              onChange={(event) => setSmtpPasswordInput(event.target.value)}
              placeholder={settings.smtpPasswordSet ? 'Пароль сохранён, оставьте пустым' : 'xsmtpsib-…'}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
          {settings.smtpReady
            ? 'SMTP заполнен полностью, письма могут идти через него.'
            : 'Чтобы SMTP заработал, нужны сервер, логин и пароль.'}{' '}
          Порт 465 это шифрование с первого байта, 587 это шифрование после приветствия. Подходят оба.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="text-[16px] font-bold text-slate-900">Отправитель</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Что человек видит в поле «от кого» и куда уходят ответы. Адрес должен быть подтверждён в Brevo, иначе
          письма отклоняются.
        </p>
        <div className="mt-2.5 space-y-2">
          <label className="block">
            <span className="text-[13px] font-semibold text-slate-600">Адрес отправителя</span>
            <input
              className="field mt-1"
              value={settings.senderEmail}
              onChange={(event) => setSettings({ ...settings, senderEmail: event.target.value })}
              placeholder="noreply@avizo.by"
              inputMode="email"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-semibold text-slate-600">Имя отправителя</span>
            <input
              className="field mt-1"
              value={settings.senderName}
              onChange={(event) => setSettings({ ...settings, senderName: event.target.value.slice(0, 60) })}
              placeholder="Avizo BY"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-semibold text-slate-600">Куда приходят ответы</span>
            <input
              className="field mt-1"
              value={settings.replyTo}
              onChange={(event) => setSettings({ ...settings, replyTo: event.target.value })}
              placeholder="sergeishuleiko@gmail.com"
              inputMode="email"
              autoComplete="off"
            />
          </label>
        </div>
      </section>

      <section className="card p-4">
        <button
          type="button"
          onClick={() => void save()}
          disabled={savingSender}
          className="btn-primary w-full px-4 disabled:opacity-60"
        >
          {savingSender ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          Сохранить настройки почты
        </button>
        {settings.apiKeySource === 'admin' && (
          <button
            type="button"
            onClick={() => void save('')}
            disabled={savingSender}
            className="mt-2 block text-[13.5px] font-semibold text-rose-600 transition hover:text-rose-700 disabled:opacity-60"
          >
            Убрать ключ Brevo из админки
          </button>
        )}
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
          Кнопка сохраняет все поля сразу: способ, ключи и отправителя. После сохранения нажмите «Отправить
          проверочное письмо мне» выше, чтобы убедиться, что письма уходят.
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
          Введённое сохраняется в черновик этого браузера, поэтому можно переключиться на Brevo, скопировать данные и
          вернуться: поля останутся заполненными. После сохранения черновик очищается.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="text-[16px] font-bold text-slate-900">Секреты функции</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Запасной вариант. Ключи и отправителя удобнее задавать в админке выше: там они главнее. Секреты в Supabase
          нужны, только если админка недоступна или при первом запуске.
        </p>
        <div className="mt-2 space-y-1.5">
          {SECRETS.map((secret) => (
            <CopyRow key={secret.name} label={secret.name} value={secret.hint} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={SECRETS_PAGE} target="_blank" rel="noreferrer" className="btn-primary px-4">
            Открыть секреты
          </a>
          <a href={FUNCTIONS_PAGE} target="_blank" rel="noreferrer" className="btn-ghost px-4">
            Открыть функции
          </a>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-slate-900">
          <Database size={16} className="text-brand-600" />
          Схема базы
        </h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Всё уже применено: таблицы писем, проверка лимитов, сводка и настройки отправителя. Код ниже нужен, только
          если проект поднимают с нуля или переносят на другой Supabase. Повторно запускать не нужно.
        </p>
        <pre className="mt-2.5 max-h-[220px] overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[13px] leading-relaxed text-slate-100">
          {SETUP_SQL}
        </pre>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard
                .writeText(SETUP_SQL)
                .then(() => show('Код скопирован', 'success'))
                .catch(() => show('Скопируйте вручную', 'error'))
            }
            className="btn-primary px-4"
          >
            Скопировать код
          </button>
          <a href={SQL_PAGE} target="_blank" rel="noreferrer" className="btn-ghost px-4">
            Открыть SQL Editor
          </a>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="text-[16px] font-bold text-slate-900">Чтобы письма не попадали в спам</h2>
        <ol className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-slate-600">
          <li>1. В Brevo добавьте домен avizo.by в разделе «Отправители и домены» и пройдите проверку.</li>
          <li>2. Пропишите у регистратора DNS-записи, которые покажет Brevo: SPF, DKIM и DMARC.</li>
          <li>3. Отправляйте только с адреса на avizo.by, а не с почты на gmail или mail.ru.</li>
          <li>4. После смены записей подождите несколько часов: DNS обновляется не сразу.</li>
        </ol>
        <a href={BREVO_DOMAIN_PAGE} target="_blank" rel="noreferrer" className="btn-ghost mt-2 inline-flex px-4">
          Открыть домены в Brevo
        </a>
      </section>

      <section className="card p-4">
        <h2 className="text-[16px] font-bold text-slate-900">Если позже появится свой сервер</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Функция ходит в Brevo по адресу api.brevo.com. Когда появится свой почтовый сервер, достаточно поменять
          адрес и ключ в секретах и одну строку в функции. Код сайта и тексты писем останутся прежними.
        </p>
      </section>
    </div>
  )
}
