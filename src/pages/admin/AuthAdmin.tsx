import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { clearSiteSettingsCache } from '../../hooks/useSiteSettings'
import type { IntegrationSettings, SiteSettings } from '../../lib/types'
import {
  errorMessage,
  fetchIntegrationSettings,
  fetchSiteSettings,
  saveIntegrationSettings,
  saveSiteSettings,
} from '../../lib/queries'
import { getEnabledAuthProviders, getSupabase, SUPABASE_URL } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { EMPTY_INTEGRATION } from './IntegrationsAdmin'
import { EMPTY_SETTINGS } from './shared'

const PROJECT_REF = SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0]
const REDIRECT_URI = SUPABASE_URL ? `${SUPABASE_URL}/auth/v1/callback` : ''
const YANDEX_REDIRECT_URI = SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/yandex-auth` : ''
const SUPABASE_PROVIDERS = PROJECT_REF
  ? `https://supabase.com/dashboard/project/${PROJECT_REF}/auth/providers`
  : 'https://supabase.com/dashboard'

export function AuthAdmin() {
  const { show } = useToast()
  const [settings, setSettings] = useState<SiteSettings>(EMPTY_SETTINGS)
  const [integration, setIntegration] = useState<IntegrationSettings>(EMPTY_INTEGRATION)
  const [providers, setProviders] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [applying, setApplying] = useState(false)
  const [showGoogleSecret, setShowGoogleSecret] = useState(false)
  const [showYandexSecret, setShowYandexSecret] = useState(false)
  const [copied, setCopied] = useState<'google' | 'yandex' | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([fetchSiteSettings(), fetchIntegrationSettings(), getEnabledAuthProviders()])
      .then(([data, secrets, list]) => {
        if (!active) return
        if (data) setSettings({ ...EMPTY_SETTINGS, ...data })
        if (secrets) setIntegration({ ...EMPTY_INTEGRATION, ...secrets })
        setProviders(list)
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const save = async () => {
    setSaving(true)
    try {
      const [saved, savedSecrets] = await Promise.all([
        saveSiteSettings({
          google_client_id: settings.google_client_id?.trim() || '',
          yandex_client_id: settings.yandex_client_id?.trim() || '',
        }),
        saveIntegrationSettings({
          google_client_secret: integration.google_client_secret?.trim() || '',
          yandex_client_secret: integration.yandex_client_secret?.trim() || '',
        }),
      ])
      setSettings({ ...EMPTY_SETTINGS, ...saved })
      setIntegration({ ...EMPTY_INTEGRATION, ...savedSecrets })
      clearSiteSettingsCache()
      show('Настройки входов сохранены', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const applyGoogle = async () => {
    setApplying(true)
    try {
      const { data, error } = await getSupabase().functions.invoke('google-auth-apply', { method: 'POST' })
      if (error) throw error
      const payload = (data ?? {}) as { error?: string }
      if (payload.error) throw new Error(payload.error)
      show('Google-вход обновлён в Supabase', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setApplying(false)
    }
  }

  const copyValue = async (kind: 'google' | 'yandex', value: string) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      show('Не удалось скопировать, выделите адрес вручную', 'error')
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
      </div>
    )
  }

  const googleOn = providers.includes('google')
  const emailOn = providers.includes('email')
  const telegramBot = (settings.telegram_bot || '').trim().replace(/^@/, '')

  const methods = [
    { label: 'Почта и пароль', on: emailOn, note: 'Основной способ входа' },
    { label: 'Google', on: googleOn, note: googleOn ? 'Кнопка показывается на сайте' : 'Выключен в Supabase' },
    { label: 'Telegram', on: Boolean(telegramBot), note: telegramBot ? `Бот @${telegramBot}` : 'Бот не указан' },
    {
      label: 'Яндекс',
      on: Boolean((settings.yandex_client_id || '').trim()),
      note: (settings.yandex_client_id || '').trim() ? 'Кнопка показывается на сайте' : 'Не настроен',
    },
  ]

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[16px] font-bold text-slate-900">Способы входа</p>
        <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
          Здесь видно, какие кнопки сейчас показываются на сайте. Сами ключи хранятся в Supabase, секреты на сайте
          не сохраняются.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {methods.map((method) => (
            <div
              key={method.label}
              className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-slate-800">{method.label}</p>
                <p className="truncate text-[13.5px] text-slate-500">{method.note}</p>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-full px-2 py-0.5 text-[12.5px] font-semibold',
                  method.on ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-200 text-slate-500',
                )}
              >
                {method.on ? 'включён' : 'выключен'}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-4">
        <p className="text-[16px] font-bold text-slate-900">Google</p>
        <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
          Client ID хранится здесь для справки: его можно скопировать и вставить в Google Cloud или Supabase. Секрет
          (Client Secret) в целях безопасности не сохраняется на сайте.
        </p>

        <label className="mt-3 block">
          <span className="text-[14.5px] font-semibold text-slate-800">Client ID</span>
          <input
            value={settings.google_client_id ?? ''}
            onChange={(event) => setSettings((prev) => ({ ...prev, google_client_id: event.target.value }))}
            placeholder="1234567890-abc.apps.googleusercontent.com"
            className="field mt-1"
          />
        </label>

        <label className="mt-3 block">
          <span className="text-[14.5px] font-semibold text-slate-800">Client Secret</span>
          <span className="mt-0.5 block text-[13px] text-slate-400">
            Виден только администратору. Применяется к Supabase кнопкой ниже.
          </span>
          <div className="relative mt-1">
            <input
              type={showGoogleSecret ? 'text' : 'password'}
              value={integration.google_client_secret ?? ''}
              onChange={(event) => setIntegration((prev) => ({ ...prev, google_client_secret: event.target.value }))}
              placeholder="GOCSPX-..."
              className="field pr-10"
            />
            <button
              type="button"
              onClick={() => setShowGoogleSecret((value) => !value)}
              aria-label={showGoogleSecret ? 'Скрыть секрет' : 'Показать секрет'}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
            >
              {showGoogleSecret ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <div className="mt-3">
          <span className="text-[14.5px] font-semibold text-slate-800">Адрес возврата (redirect URI)</span>
          <p className="mt-0.5 text-[13px] text-slate-400">Этот адрес вставляется в Google Cloud без изменений.</p>
          <div className="mt-1 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
            <code className="min-w-0 flex-1 truncate text-[13.5px] text-slate-700">{REDIRECT_URI || 'не настроен'}</code>
            <button
              type="button"
              onClick={() => void copyValue('google', REDIRECT_URI)}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[13.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200"
            >
              {copied === 'google' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              {copied === 'google' ? 'Скопирован' : 'Копировать'}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary px-4 py-2 text-[14.5px]">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            Сохранить
          </button>
          <button
            type="button"
            onClick={() => void applyGoogle()}
            disabled={applying}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[14.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200 disabled:opacity-60"
          >
            {applying ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            Применить в Supabase
          </button>
          <a
            href="https://console.cloud.google.com/auth/clients?project=blackbiz-406610"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[14.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200"
          >
            Google Cloud
            <ExternalLink size={12} className="text-slate-400" />
          </a>
          <a
            href="https://console.cloud.google.com/auth/audience?project=blackbiz-406610"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[14.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200"
          >
            Публикация приложения
            <ExternalLink size={12} className="text-slate-400" />
          </a>
          <a
            href={SUPABASE_PROVIDERS}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[14.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200"
          >
            Supabase: провайдеры
            <ExternalLink size={12} className="text-slate-400" />
          </a>
        </div>

        <details className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <summary className="cursor-pointer text-[14.5px] font-semibold text-slate-700">
            Как подключить Google с нуля
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[14px] leading-relaxed text-slate-600">
            <li>В Google Cloud создайте проект и экран согласия: название Avizo BY, тип External, ссылка на политику.</li>
            <li>Создайте OAuth client ID типа Web application.</li>
            <li>В Authorized JavaScript origins добавьте https://avizo.by.</li>
            <li>В Authorized redirect URIs вставьте адрес возврата из блока выше.</li>
            <li>Скопируйте Client ID и Client Secret.</li>
            <li>В Supabase откройте Authentication - Providers - Google, включите и вставьте оба значения.</li>
            <li>В Google Cloud на странице Audience нажмите Publish app.</li>
          </ol>
        </details>
      </div>

      <div className="card p-4">
        <p className="text-[16px] font-bold text-slate-900">Яндекс</p>
        <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
          Вход работает через отдельную функцию Supabase. Client ID хранится здесь для справки, секрет - только
          в секретах функции и на сайте не сохраняется.
        </p>

        <label className="mt-3 block">
          <span className="text-[14.5px] font-semibold text-slate-800">Client ID</span>
          <input
            value={settings.yandex_client_id ?? ''}
            onChange={(event) => setSettings((prev) => ({ ...prev, yandex_client_id: event.target.value }))}
            placeholder="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
            className="field mt-1"
          />
        </label>

        <label className="mt-3 block">
          <span className="text-[14.5px] font-semibold text-slate-800">Client Secret</span>
          <span className="mt-0.5 block text-[13px] text-slate-400">
            Виден только администратору. Вход через Яндекс подхватит новый секрет сразу.
          </span>
          <div className="relative mt-1">
            <input
              type={showYandexSecret ? 'text' : 'password'}
              value={integration.yandex_client_secret ?? ''}
              onChange={(event) => setIntegration((prev) => ({ ...prev, yandex_client_secret: event.target.value }))}
              placeholder="секрет приложения Яндекса"
              className="field pr-10"
            />
            <button
              type="button"
              onClick={() => setShowYandexSecret((value) => !value)}
              aria-label={showYandexSecret ? 'Скрыть секрет' : 'Показать секрет'}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
            >
              {showYandexSecret ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <div className="mt-3">
          <span className="text-[14.5px] font-semibold text-slate-800">Redirect URI для приложения Яндекса</span>
          <p className="mt-0.5 text-[13px] text-slate-400">Вставляется в oauth.yandex.ru без изменений.</p>
          <div className="mt-1 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
            <code className="min-w-0 flex-1 truncate text-[13.5px] text-slate-700">
              {YANDEX_REDIRECT_URI || 'не настроен'}
            </code>
            <button
              type="button"
              onClick={() => void copyValue('yandex', YANDEX_REDIRECT_URI)}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[13.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200"
            >
              {copied === 'yandex' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              {copied === 'yandex' ? 'Скопирован' : 'Копировать'}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary px-4 py-2 text-[14.5px]">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            Сохранить
          </button>
          <a
            href="https://oauth.yandex.ru/client/new"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[14.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-200"
          >
            Создать приложение
            <ExternalLink size={12} className="text-slate-400" />
          </a>
        </div>

        <details className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5">
          <summary className="cursor-pointer text-[14.5px] font-semibold text-slate-700">
            Как подключить Яндекс
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[14px] leading-relaxed text-slate-600">
            <li>В oauth.yandex.ru создайте приложение Avizo BY, платформа «Веб-сервисы».</li>
            <li>В Redirect URI вставьте адрес из блока выше.</li>
            <li>В доступах отметьте почту и логин (login:email, login:info).</li>
            <li>Скопируйте ClientID и секрет.</li>
            <li>ClientID впишите в поле выше и сохраните.</li>
            <li>Секрет добавьте в Supabase: Edge Functions - Secrets - YANDEX_CLIENT_SECRET.</li>
          </ol>
        </details>
      </div>
    </div>
  )
}
