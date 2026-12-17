import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Database, Loader2, Mail, Save, Send } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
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

const SETUP_SQL = `${MIGRATION_SQL.trimEnd()}\n\n${MIGRATION_SENDER_SQL.trimEnd()}\n\n${MIGRATION_KEY_SQL.trimEnd()}\n`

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
      <span className="w-[150px] shrink-0 font-mono text-[11px] font-semibold text-slate-600">{label}</span>
      <span className="flex-1 text-[11px] leading-relaxed text-slate-500">{value}</span>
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
  const [sender, setSender] = useState<MailSettings>({
    senderEmail: '',
    senderName: '',
    replyTo: '',
    apiKeySet: false,
    apiKeyHint: '',
    apiKeySource: 'none',
  })
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [testing, setTesting] = useState(false)
  const [savingSender, setSavingSender] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [nextStats, nextSender] = await Promise.all([fetchMailStats(), fetchMailSettings().catch(() => null)])
      setStats(nextStats)
      if (nextSender) setSender(nextSender)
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

  const saveSender = async (apiKey?: string) => {
    setSavingSender(true)
    try {
      show(
        await saveMailSettings({
          senderEmail: sender.senderEmail,
          senderName: sender.senderName,
          replyTo: sender.replyTo,
          ...(apiKey === undefined ? (apiKeyInput.trim() ? { apiKey: apiKeyInput } : {}) : { apiKey }),
        }),
        'success',
      )
      setApiKeyInput('')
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
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Mail size={16} className="text-brand-600" />
          Письма сайта
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Сайт отправляет ровно два письма: подтверждение почты при регистрации и ссылку для сброса пароля. Рассылок
          и уведомлений нет. Письма собирает и отправляет функция auth-mail через REST API Brevo, ключ хранится в
          секретах Supabase и на сайт не попадает.
        </p>
        <ul className="mt-2 space-y-1 text-[11.5px] leading-relaxed text-slate-600">
          <li>Ссылка и код действуют 30 минут и подходят один раз.</li>
          <li>Повторная отправка: не чаще раза в 60 секунд, до 5 писем в час на адрес.</li>
          <li>Одноразовые почты вроде mailinator отклоняются.</li>
          <li>При ошибке Brevo человек видит понятный текст, а не техническую ошибку.</li>
        </ul>
      </section>

      <section className="card p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-bold text-slate-900">За сутки</h2>
          <button
            type="button"
            onClick={() => void load()}
            className="text-[11.5px] font-semibold text-brand-600 transition hover:text-brand-700"
          >
            Обновить
          </button>
        </div>
        {loading ? (
          <p className="mt-2 flex items-center gap-2 text-[12px] text-slate-500">
            <Loader2 size={14} className="animate-spin" /> Считаем…
          </p>
        ) : stats ? (
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-emerald-50 px-3 py-2">
              <p className="text-[18px] font-extrabold text-emerald-700">{stats.sent}</p>
              <p className="text-[11px] font-semibold text-emerald-700">отправлено</p>
            </div>
            <div className="rounded-xl bg-amber-50 px-3 py-2">
              <p className="text-[18px] font-extrabold text-amber-700">{stats.blocked}</p>
              <p className="text-[11px] font-semibold text-amber-700">по лимиту</p>
            </div>
            <div className="rounded-xl bg-rose-50 px-3 py-2">
              <p className="text-[18px] font-extrabold text-rose-700">{stats.errors}</p>
              <p className="text-[11px] font-semibold text-rose-700">ошибок</p>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[11.5px] leading-relaxed text-slate-500">
            Данных нет. Скорее всего функция ещё не задеплоена или миграция не применена.
          </p>
        )}

        {stats && stats.last.length > 0 && (
          <div className="mt-3 space-y-1">
            {stats.last.map((row, index) => (
              <div
                key={`${row.created_at}-${index}`}
                className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]"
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
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
          Письмо идёт по шаблону сброса пароля на почту администратора. Так видно, что ключ Brevo и адрес отправителя
          верные.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="text-[14px] font-bold text-slate-900">Отправитель и ключ Brevo</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Всё для отправки писем в одном месте. Меняется здесь и работает сразу, без передеплоя. Адрес отправителя
          должен быть подтверждён в Brevo, иначе письма отклоняются.
        </p>
        <div className="mt-2.5 space-y-2">
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Адрес отправителя</span>
            <input
              className="field mt-1"
              value={sender.senderEmail}
              onChange={(event) => setSender({ ...sender, senderEmail: event.target.value })}
              placeholder="noreply@avizo.by"
              inputMode="email"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Имя отправителя</span>
            <input
              className="field mt-1"
              value={sender.senderName}
              onChange={(event) => setSender({ ...sender, senderName: event.target.value.slice(0, 60) })}
              placeholder="Avizo BY"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Куда приходят ответы</span>
            <input
              className="field mt-1"
              value={sender.replyTo}
              onChange={(event) => setSender({ ...sender, replyTo: event.target.value })}
              placeholder="sergeishuleiko@gmail.com"
              inputMode="email"
              autoComplete="off"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-slate-600">Ключ Brevo (API v3)</span>
            <input
              className="field mt-1"
              type="password"
              value={apiKeyInput}
              onChange={(event) => setApiKeyInput(event.target.value)}
              placeholder={sender.apiKeySet ? 'Ключ сохранён, оставьте пустым' : 'xkeysib-…'}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          {sender.apiKeySource === 'admin'
            ? `Ключ сохранён в админке, заканчивается на ${sender.apiKeyHint}. Поле выше оставьте пустым, чтобы не менять.`
            : sender.apiKeySource === 'secret'
              ? `Ключ берётся из секретов Supabase, заканчивается на ${sender.apiKeyHint}. Ключ, вписанный здесь, главнее.`
              : 'Ключ не задан, письма не отправляются. Вставьте ключ из Brevo, раздел SMTP и API, вкладка API Keys.'}
        </p>
        <button
          type="button"
          onClick={() => void saveSender()}
          disabled={savingSender}
          className="btn-primary mt-3 px-4 disabled:opacity-60"
        >
          {savingSender ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          Сохранить
        </button>
        {sender.apiKeySource === 'admin' && (
          <button
            type="button"
            onClick={() => void saveSender('')}
            disabled={savingSender}
            className="mt-2 block text-[11.5px] font-semibold text-rose-600 transition hover:text-rose-700 disabled:opacity-60"
          >
            Убрать ключ из админки
          </button>
        )}
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
          После сохранения отправьте проверочное письмо: сразу видно, принимает ли Brevo новый адрес и ключ.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="text-[14px] font-bold text-slate-900">Секреты функции</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Supabase, раздел Edge Functions, вкладка Secrets. Значения вводятся только там.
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
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Database size={16} className="text-brand-600" />
          Схема базы
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Всё уже применено: таблицы писем, проверка лимитов, сводка и настройки отправителя. Код ниже нужен, только
          если проект поднимают с нуля или переносят на другой Supabase. Повторно запускать не нужно.
        </p>
        <pre className="mt-2.5 max-h-[220px] overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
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
        <h2 className="text-[14px] font-bold text-slate-900">Чтобы письма не попадали в спам</h2>
        <ol className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-slate-600">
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
        <h2 className="text-[14px] font-bold text-slate-900">Если позже появится свой сервер</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Функция ходит в Brevo по адресу api.brevo.com. Когда появится свой почтовый сервер, достаточно поменять
          адрес и ключ в секретах и одну строку в функции. Код сайта и тексты писем останутся прежними.
        </p>
      </section>
    </div>
  )
}
