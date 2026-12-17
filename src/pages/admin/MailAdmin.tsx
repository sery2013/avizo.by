import { useEffect, useState } from 'react'
import { Check, Copy, Eye, EyeOff, Loader2, Mail, Send } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { RowSkeleton } from '../../components/ui/Skeleton'
import type { MailSettings } from '../../lib/types'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../lib/supabase'
import { errorMessage, fetchMailSettings, saveMailSettings, sendBrevoTest } from '../../lib/queries'

const EMPTY: MailSettings = {
  brevo_smtp_login: '',
  brevo_smtp_key: '',
  brevo_api_key: '',
  mail_sender_email: '',
  mail_sender_name: 'Avizo BY',
  mail_enabled: false,
}

const MIGRATION_SQL = `alter table public.app_settings
  add column if not exists brevo_smtp_login text default '',
  add column if not exists brevo_smtp_key text default '',
  add column if not exists brevo_api_key text default '',
  add column if not exists mail_sender_email text default '',
  add column if not exists mail_sender_name text default 'Avizo BY',
  add column if not exists mail_enabled boolean not null default false;`

const PROJECT_REF = SUPABASE_URL.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] ?? ''
const SMTP_PAGE = PROJECT_REF
  ? `https://supabase.com/dashboard/project/${PROJECT_REF}/auth/smtp`
  : 'https://supabase.com/dashboard'
const AUTH_PAGE = PROJECT_REF
  ? `https://supabase.com/dashboard/project/${PROJECT_REF}/auth/providers`
  : 'https://supabase.com/dashboard'

function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    } catch {
      setDone(false)
    }
  }
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2">
      <div className="min-w-0">
        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="truncate font-mono text-[12px] text-slate-800">{value || 'не заполнено'}</p>
      </div>
      <button
        type="button"
        onClick={() => void copy()}
        disabled={!value}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 disabled:opacity-40"
        aria-label={`Скопировать: ${label}`}
      >
        {done ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
      </button>
    </div>
  )
}

export function MailAdmin() {
  const { show } = useToast()
  const [mail, setMail] = useState<MailSettings>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [keyVisible, setKeyVisible] = useState(false)
  const [testTo, setTestTo] = useState('')
  const [confirmation, setConfirmation] = useState<boolean | null>(null)
  const [needsMigration, setNeedsMigration] = useState(false)

  useEffect(() => {
    let active = true
    fetchMailSettings()
      .then((data) => {
        if (active && data) setMail({ ...EMPTY, ...data })
      })
      .catch((error) => {
        const text = errorMessage(error)
        // Колонок ещё нет: база не обновлена. Показываем SQL, а не непонятную ошибку.
        if (/does not exist|42703/i.test(text)) setNeedsMigration(true)
        else show(text, 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    if (SUPABASE_URL && SUPABASE_ANON_KEY) {
      fetch(`${SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { mailer_autoconfirm?: boolean } | null) => {
          // mailer_autoconfirm = true значит «подтверждение почты выключено».
          if (active && data) setConfirmation(data.mailer_autoconfirm === false)
        })
        .catch(() => undefined)
    }

    return () => {
      active = false
    }
  }, [show])

  const ready = Boolean(mail.brevo_smtp_login.trim() && mail.brevo_smtp_key.trim() && mail.mail_sender_email.trim())

  const save = async () => {
    setSaving(true)
    try {
      await saveMailSettings({
        brevo_smtp_login: mail.brevo_smtp_login.trim(),
        brevo_smtp_key: mail.brevo_smtp_key.trim(),
        brevo_api_key: mail.brevo_api_key.trim(),
        mail_sender_email: mail.mail_sender_email.trim(),
        mail_sender_name: mail.mail_sender_name.trim() || 'Avizo BY',
        mail_enabled: mail.mail_enabled,
      })
      show('Настройки почты сохранены', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const test = async () => {
    if (!mail.brevo_api_key.trim() || !mail.mail_sender_email.trim()) {
      show('Впишите ключ API Brevo и адрес отправителя', 'error')
      return
    }
    if (!testTo.trim() || !testTo.includes('@')) {
      show('Укажите адрес, куда отправить проверочное письмо', 'error')
      return
    }
    setTesting(true)
    try {
      await sendBrevoTest(
        mail.brevo_api_key.trim(),
        mail.mail_sender_email.trim(),
        mail.mail_sender_name.trim() || 'Avizo BY',
        testTo.trim(),
      )
      show('Письмо отправлено. Проверьте «Входящие» и папку «Спам»', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setTesting(false)
    }
  }

  if (loading) return <RowSkeleton count={3} />

  if (needsMigration) {
    return (
      <div className="space-y-3">
        <section className="card p-4">
          <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
            <Mail size={16} className="text-brand-600" />
            Сначала обновите базу
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
            Для вкладки нужны новые поля в таблице настроек. Откройте Supabase, раздел SQL Editor,
            вставьте код ниже и нажмите Run. Это одна минута и только один раз.
          </p>
          <pre className="mt-2.5 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
            {MIGRATION_SQL}
          </pre>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(MIGRATION_SQL).then(() => show('Код скопирован', 'success')).catch(() => show('Скопируйте вручную', 'error'))}
              className="btn-primary px-4"
            >
              Скопировать код
            </button>
            {PROJECT_REF ? (
              <a
                href={`https://supabase.com/dashboard/project/${PROJECT_REF}/sql/new`}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost px-4"
              >
                Открыть SQL Editor
              </a>
            ) : null}
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Mail size={16} className="text-brand-600" />
          Почта через Brevo
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Сайт отправляет всего два письма: подтверждение почты при регистрации и ссылку для сброса
          пароля. Рассылок, уведомлений и напоминаний нет. Оба письма шлёт Supabase со своего общего
          сервера: у него маленький лимит, и письма часто попадают в спам. Свой SMTP-сервер Brevo
          снимает лимит и даёт нормальную доставку.
        </p>
        <p className="mt-1.5 text-[11.5px] font-semibold text-slate-600">
          Подтверждение почты в Supabase сейчас:{' '}
          <span className={confirmation === false ? 'text-amber-600' : 'text-emerald-600'}>
            {confirmation === null ? 'не удалось узнать' : confirmation ? 'включено' : 'выключено'}
          </span>
        </p>

        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Адрес отправителя</span>
            <input
              value={mail.mail_sender_email}
              onChange={(event) => setMail({ ...mail, mail_sender_email: event.target.value })}
              placeholder="no-reply@avizo.by"
              autoComplete="off"
              className="field mt-1 w-full"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              Адрес на вашем домене. В Brevo он должен быть подтверждён в разделе «Отправители».
            </span>
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Имя отправителя</span>
            <input
              value={mail.mail_sender_name}
              onChange={(event) => setMail({ ...mail, mail_sender_name: event.target.value })}
              placeholder="Avizo BY"
              className="field mt-1 w-full"
            />
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Логин SMTP из Brevo</span>
            <input
              value={mail.brevo_smtp_login}
              onChange={(event) => setMail({ ...mail, brevo_smtp_login: event.target.value })}
              placeholder="ваша почта от аккаунта Brevo"
              autoComplete="off"
              className="field mt-1 w-full font-mono text-[12px]"
            />
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Ключ SMTP из Brevo</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type={keyVisible ? 'text' : 'password'}
                value={mail.brevo_smtp_key}
                onChange={(event) => setMail({ ...mail, brevo_smtp_key: event.target.value })}
                placeholder="xsmtpsib-..."
                autoComplete="off"
                className="field flex-1 font-mono text-[12px]"
              />
              <button
                type="button"
                onClick={() => setKeyVisible(!keyVisible)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200"
                aria-label={keyVisible ? 'Скрыть ключ' : 'Показать ключ'}
              >
                {keyVisible ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Ключ API Brevo (v3)</span>
            <input
              type="password"
              value={mail.brevo_api_key}
              onChange={(event) => setMail({ ...mail, brevo_api_key: event.target.value })}
              placeholder="xkeysib-..."
              autoComplete="off"
              className="field mt-1 w-full font-mono text-[12px]"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              Нужен только для проверочного письма с этой страницы. Необязателен.
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary px-4">
              {saving ? <Loader2 size={15} className="animate-spin" /> : null}
              Сохранить
            </button>
          </div>

          <p className={ready ? 'text-[11.5px] font-semibold text-emerald-600' : 'text-[11.5px] font-semibold text-amber-600'}>
            {ready ? 'Данные заполнены, можно переносить в Supabase' : 'Не хватает логина, ключа или адреса отправителя'}
          </p>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="text-[14px] font-bold text-slate-900">Что вписать в Supabase</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Откройте Supabase, раздел Authentication, вкладка Emails, блок SMTP Settings, включите
          «Enable Custom SMTP» и перенесите значения ниже.
        </p>
        <div className="mt-2.5 space-y-1.5">
          <CopyRow label="Host" value="smtp-relay.brevo.com" />
          <CopyRow label="Port" value="587" />
          <CopyRow label="Username" value={mail.brevo_smtp_login.trim()} />
          <CopyRow label="Password" value={mail.brevo_smtp_key.trim()} />
          <CopyRow label="Sender email" value={mail.mail_sender_email.trim()} />
          <CopyRow label="Sender name" value={mail.mail_sender_name.trim()} />
        </div>
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-800">
          Рядом, в разделе Authentication, вкладка URL Configuration, проверьте: Site URL должен быть
          <span className="font-semibold"> https://avizo.by</span>, а в Redirect URLs добавлен
          <span className="font-semibold"> https://avizo.by/</span>. Без этого ссылка из письма
          приведёт не туда.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={SMTP_PAGE} target="_blank" rel="noreferrer" className="btn-primary px-4">
            Открыть настройки SMTP
          </a>
          <a href={AUTH_PAGE} target="_blank" rel="noreferrer" className="btn-ghost px-4">
            Настройки входа
          </a>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="text-[14px] font-bold text-slate-900">Проверка письма</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Письмо уходит через API Brevo с тем же ключом и отправителем. Если оно дошло, данные верные.
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <input
            value={testTo}
            onChange={(event) => setTestTo(event.target.value)}
            placeholder="куда отправить, например своя почта"
            autoComplete="off"
            className="field min-w-[220px] flex-1"
          />
          <button type="button" onClick={() => void test()} disabled={testing} className="btn-ghost px-4">
            {testing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            Отправить
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          Доставку и ошибки видно в Brevo: Transactional, затем Logs. Там же причина, если письмо не ушло.
        </p>
      </section>

      <section className="card p-4">
        <h2 className="text-[14px] font-bold text-slate-900">Чтобы письма не попадали в спам</h2>
        <ol className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-slate-600">
          <li>1. В Brevo добавьте домен avizo.by в разделе «Отправители и домены» и пройдите проверку домена.</li>
          <li>2. Пропишите у регистратора DNS-записи, которые покажет Brevo: SPF, DKIM и DMARC. Без них почтовые службы не доверяют отправителю.</li>
          <li>3. Отправляйте письма только с адреса на avizo.by, а не с почты на gmail или mail.ru.</li>
          <li>4. После смены записей подождите несколько часов: DNS обновляется не сразу.</li>
        </ol>
      </section>

      <section className="card p-4">
        <h2 className="text-[14px] font-bold text-slate-900">Позже свой сервер</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Когда появится свой сервер с почтой, ничего в коде менять не нужно. В Supabase в том же
          блоке SMTP Settings замените четыре значения: Host, Port, Username, Password. Всё
          остальное останется как есть, письма пойдут уже через ваш сервер и без чужих лимитов.
        </p>
      </section>
    </div>
  )
}
