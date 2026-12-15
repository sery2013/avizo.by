import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { clearSiteSettingsCache } from '../../hooks/useSiteSettings'
import { DEFAULT_PRIVACY_POLICY } from '../../lib/legal'
import type { SiteSettings } from '../../lib/types'
import { errorMessage, fetchSiteSettings, saveSiteSettings } from '../../lib/queries'
import { cn } from '../../lib/utils'
import { EMPTY_SETTINGS } from './shared'


export function SettingsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<SiteSettings>(EMPTY_SETTINGS)
  const [initialPrivacy, setInitialPrivacy] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchSiteSettings()
      .then((data) => {
        if (active && data) {
          setForm({ ...EMPTY_SETTINGS, ...data })
          setInitialPrivacy(data.privacy_body ?? '')
        }
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const update = (key: keyof SiteSettings, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const save = async () => {
    setSaving(true)
    try {
      const patch: Partial<SiteSettings> = {}
      SETTINGS_FIELDS.forEach(({ key }) => {
        const value = String(form[key] ?? '').trim()
        ;(patch as Record<string, string>)[key] = value
      })
      patch.home_limit = Math.min(Math.max(Number(form.home_limit) || 9, 3), 24)
      patch.privacy_body = String(form.privacy_body ?? '').trim()
      if (patch.privacy_body !== initialPrivacy.trim()) {
        patch.privacy_updated_at = new Date().toISOString()
      }
      await saveSiteSettings(patch)
      clearSiteSettingsCache()
      setInitialPrivacy(patch.privacy_body ?? '')
      show('Футер сохранён', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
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

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Футер сайта</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Эти данные видят все посетители внизу каждой страницы: контакты, описание проекта и мелкая строка.
          Пустые поля просто не показываются.
        </p>
      </div>

      <div className="card p-4">
        <label className="block">
          <span className="text-[12.5px] font-semibold text-slate-800">Объявлений на главной</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">
            Сколько карточек показывать в блоке «Свежие объявления». От 3 до 24, по умолчанию 9.
          </span>
          <input
            type="number"
            min={3}
            max={24}
            value={form.home_limit}
            onChange={(event) => setForm((prev) => ({ ...prev, home_limit: Number(event.target.value) }))}
            className="field mt-2 w-28"
          />
        </label>
      </div>

      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Название и описание для поисковиков</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Так сайт выглядит в Яндексе и Google: заголовок строкой и описание под ним. Эти же значения
          попадают в ссылки при пересылке в Telegram и соцсети. Пустое поле - показываем значение по умолчанию.
          Посетители увидят правки сразу, а поисковики - после ближайшего обновления сайта.
        </p>
      </div>

      <SettingsFieldList fields={SETTINGS_FIELDS.filter((field) => field.group === 'seo')} form={form} onChange={update} />

      <div className="card divide-y divide-slate-100">
        <SettingsFieldList
          fields={SETTINGS_FIELDS.filter((field) => field.group !== 'seo')}
          form={form}
          onChange={update}
          bare
        />
      </div>

      <div className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-slate-900">Политика конфиденциальности</p>
            <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
              Отдельная страница, ссылка на неё - внизу каждой страницы сайта. Разметка простая: строка с «## »
              в начале становится заголовком, с «- » - пунктом списка, пустая строка - новый абзац.
            </p>
          </div>
          <Link
            to="/privacy"
            target="_blank"
            className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600 transition hover:bg-slate-200"
          >
            Открыть
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, privacy_body: DEFAULT_PRIVACY_POLICY }))}
            className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600 transition hover:bg-slate-200"
          >
            Вставить готовый текст
          </button>
          {form.privacy_body?.trim() ? (
            <span className="text-[11.5px] text-slate-400">
              Своя редакция · {form.privacy_body.trim().length} символов
            </span>
          ) : (
            <span className="text-[11.5px] text-slate-400">Пусто - показывается готовый текст по умолчанию</span>
          )}
        </div>

        <textarea
          value={form.privacy_body ?? ''}
          onChange={(event) => update('privacy_body', event.target.value)}
          rows={16}
          placeholder="Оставьте пустым, чтобы показывать готовый текст. Или вставьте свою редакцию."
          className="field mt-2 resize-y font-mono text-[12px] leading-relaxed"
        />
        {form.privacy_updated_at ? (
          <p className="mt-1.5 text-[11px] text-slate-400">
            На странице показывается «Редакция от{' '}
            {new Date(form.privacy_updated_at).toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
            » - дата обновится при сохранении изменённого текста.
          </p>
        ) : null}
      </div>

      <button type="button" onClick={save} disabled={saving} className="btn-primary w-full">
        {saving ? <Loader2 size={16} className="animate-spin" /> : null}
        {saving ? 'Сохраняем…' : 'Сохранить футер'}
      </button>
    </div>
  )
}


export const SETTINGS_FIELDS: Array<{
  key: keyof Omit<SiteSettings, 'id' | 'updated_at'>
  label: string
  hint: string
  placeholder: string
  textarea?: boolean
  max?: number
  group?: 'seo'
}> = [
  {
    key: 'site_name',
    group: 'seo',
    label: 'Название сайта',
    hint: 'Логотип, заголовок вкладки и подпись в результатах поиска. Пусто - Avizo BY',
    placeholder: 'Avizo BY',
    max: 30,
  },
  {
    key: 'seo_title',
    group: 'seo',
    label: 'Заголовок главной страницы',
    hint: 'Строка, которую видно в Яндексе и Google. Оптимально 50-70 символов. Пусто - значение по умолчанию',
    placeholder: 'Avizo BY - квартиры, мастера, услуги и акции в городах Беларуси',
    textarea: true,
    max: 70,
  },
  {
    key: 'seo_description',
    group: 'seo',
    label: 'Описание для поисковиков',
    hint: '2 предложения под заголовком в поиске. Оптимально 140-165 символов',
    placeholder: 'Квартиры от собственников, мастера по ремонту, услуги и скидки в городах Беларуси…',
    textarea: true,
    max: 165,
  },
  {
    key: 'brand_tagline',
    label: 'Подпись под логотипом',
    hint: 'Короткая строка рядом с названием в футере',
    placeholder: 'городской сервис Беларуси',
  },
  {
    key: 'about',
    label: 'О проекте',
    hint: '1-3 предложения: что делает Avizo BY',
    placeholder: 'Жильё, мастера и услуги в городах Беларуси…',
    textarea: true,
  },
  { key: 'phone', label: 'Телефон', hint: 'Показывается ссылкой «позвонить»', placeholder: '+375 29 000-00-00' },
  { key: 'email', label: 'E-mail', hint: 'Почта для связи', placeholder: 'hello@avizo.by' },
  { key: 'telegram', label: 'Telegram', hint: 'Аккаунт поддержки, без @', placeholder: 'avizo_by' },
  {
    key: 'telegram_channel',
    label: 'Канал в Telegram',
    hint: 'Имя канала без @ - появится отдельной строкой в контактах',
    placeholder: 'avizo_by_news',
  },
  { key: 'instagram', label: 'Instagram', hint: 'Имя аккаунта без @', placeholder: 'avizo.by' },
  {
    key: 'telegram_bot',
    label: 'Бот для входа через Telegram',
    hint: 'Username без @ - включает кнопку «Войти через Telegram». Токен этого же бота - в разделе «Telegram-канал» выше. Пусто - кнопки нет',
    placeholder: 'avizo_by_login_bot',
  },
  { key: 'address', label: 'Адрес', hint: 'Город, улица, офис - по желанию', placeholder: 'Минск, ул. Немига 5' },
  { key: 'working_hours', label: 'Часы работы', hint: 'Например, пн-пт 9:00-18:00', placeholder: 'пн-пт 9:00-18:00' },
  {
    key: 'footer_note',
    label: 'Строка внизу',
    hint: 'Мелкий текст справа в нижней полосе',
    placeholder: 'Объявления публикуют пользователи. Мы не берём комиссию за просмотры.',
    textarea: true,
  },
  {
    key: 'maintenance_on',
    label: 'Режим технических работ',
    hint: 'Включён - посетители видят заглушку, вы как администратор видите сайт',
    placeholder: 'false',
  },
  {
    key: 'maintenance_text',
    label: 'Текст на странице техработ',
    hint: 'Что видит посетитель, пока включён режим технических работ',
    placeholder: 'Обычно это занимает 15-30 минут',
    textarea: true,
  },
]

export function SettingsFieldList({
  fields,
  form,
  onChange,
  bare,
}: {
  fields: typeof SETTINGS_FIELDS
  form: SiteSettings
  onChange: (key: keyof SiteSettings, value: string) => void
  bare?: boolean
}) {
  const body = fields.map(({ key, label, hint, placeholder, textarea, max }) => {
    const value = String(form[key] ?? '')
    if (key === 'maintenance_on') {
      const on = value === 'true'
      return (
        <div key={key} className={bare ? 'block p-4' : 'block border-t border-slate-100 p-4 first:border-t-0'}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[12.5px] font-semibold text-slate-800">{label}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">{hint}</span>
            </div>
            <button
              type="button"
              onClick={() => onChange(key, on ? 'false' : 'true')}
              className={cn(
                'relative h-7 w-12 shrink-0 rounded-full transition-colors',
                on ? 'bg-rose-500' : 'bg-slate-200',
              )}
              aria-pressed={on}
            >
              <span
                className={cn(
                  'absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all',
                  on ? 'left-6' : 'left-1',
                )}
              />
            </button>
          </div>
          {on && (
            <p className="mt-2 text-[11px] font-semibold text-rose-500">
              Сайт закрыт для посетителей. Вы как администратор видите его как обычно.
            </p>
          )}
        </div>
      )
    }
    return (
      <label key={key} className={bare ? 'block p-4' : 'block border-t border-slate-100 p-4 first:border-t-0'}>
        <span className="text-[12.5px] font-semibold text-slate-800">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">{hint}</span>
        {textarea ? (
          <textarea
            value={value}
            onChange={(event) => onChange(key, event.target.value)}
            placeholder={placeholder}
            rows={2}
            className="field mt-2 resize-y"
          />
        ) : (
          <input
            value={value}
            onChange={(event) => onChange(key, event.target.value)}
            placeholder={placeholder}
            className="field mt-2"
          />
        )}
        {max ? (
          <span
            className={cn(
              'mt-1 block text-right text-[11px] tabular-nums',
              value.length > max ? 'text-rose-500' : 'text-slate-400',
            )}
          >
            {value.length} / {max}
          </span>
        ) : null}
      </label>
    )
  })
  return bare ? <>{body}</> : <div className="card">{body}</div>
}

