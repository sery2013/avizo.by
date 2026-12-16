import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { clearSiteSettingsCache } from '../../hooks/useSiteSettings'
import type { SiteSettings } from '../../lib/types'
import { errorMessage, fetchSiteSettings, saveSiteSettings } from '../../lib/queries'
import { cn } from '../../lib/utils'
import { EMPTY_SETTINGS } from './shared'


const SITE_SECTIONS: Array<{
  group: 'brand' | 'contacts' | 'social' | 'footer'
  title: string
  hint: string
}> = [
  {
    group: 'brand',
    title: 'Название и описание',
    hint: 'Короткая подпись рядом с логотипом и абзац о проекте. Видны в футере на каждой странице.',
  },
  {
    group: 'contacts',
    title: 'Контакты',
    hint: 'Телефон, почта, адрес и часы работы. Пустые поля не показываются.',
  },
  {
    group: 'social',
    title: 'Соцсети и вход через Telegram',
    hint: 'Ссылки на аккаунты и бот для входа. Имена пишем без собаки.',
  },
  {
    group: 'footer',
    title: 'Нижняя строка',
    hint: 'Мелкий текст в самой нижней полосе сайта.',
  },
]


export function SettingsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<SiteSettings>(EMPTY_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchSiteSettings()
      .then((data) => {
        if (active && data) {
          setForm({ ...EMPTY_SETTINGS, ...data })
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
      await saveSiteSettings(patch)
      clearSiteSettingsCache()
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
        <p className="text-[14px] font-bold text-slate-900">Тексты и контакты</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Эти данные видят все посетители внизу каждой страницы. Поля разложены по разделам: название и
          описание, контакты, соцсети и нижняя строка. Пустые поля просто не показываются.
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

      <section className="card p-4">
        <h2 className="text-[14px] font-bold text-slate-900">Для поисковиков</h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Так сайт выглядит в Яндексе и Google. Пустое поле - показываем значение по умолчанию.
        </p>
        <div className="-mx-4 mt-2 border-t border-slate-100">
          <SettingsFieldList
            fields={SETTINGS_FIELDS.filter((field) => field.group === 'seo')}
            form={form}
            onChange={update}
            bare
          />
        </div>
      </section>

      {SITE_SECTIONS.map((section) => {
        const fields = SETTINGS_FIELDS.filter((field) => field.group === section.group)
        if (!fields.length) return null
        return (
          <section key={section.group} className="card p-4">
            <h2 className="text-[14px] font-bold text-slate-900">{section.title}</h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">{section.hint}</p>
            <div className="-mx-4 mt-2 border-t border-slate-100">
              <SettingsFieldList fields={fields} form={form} onChange={update} bare />
            </div>
          </section>
        )
      })}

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
  group?: 'seo' | 'brand' | 'contacts' | 'social' | 'footer'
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
    group: 'brand',
    label: 'Подпись под логотипом',
    hint: 'Короткая строка рядом с названием в футере',
    placeholder: 'городской сервис Беларуси',
  },
  {
    key: 'about',
    group: 'brand',
    label: 'О проекте',
    hint: '1-3 предложения: что делает Avizo BY',
    placeholder: 'Жильё, мастера и услуги в городах Беларуси…',
    textarea: true,
  },
  { key: 'phone', group: 'contacts', label: 'Телефон', hint: 'Показывается ссылкой «позвонить»', placeholder: '+375 29 000-00-00' },
  { key: 'email', group: 'contacts', label: 'E-mail', hint: 'Почта для связи', placeholder: 'hello@avizo.by' },
  { key: 'telegram', group: 'social', label: 'Telegram', hint: 'Аккаунт поддержки, без @', placeholder: 'avizo_by' },
  {
    key: 'telegram_channel',
    group: 'social',
    label: 'Канал в Telegram',
    hint: 'Имя канала без @ - появится отдельной строкой в контактах',
    placeholder: 'avizo_by_news',
  },
  { key: 'instagram', group: 'social', label: 'Instagram', hint: 'Имя аккаунта без @', placeholder: 'avizo.by' },
  {
    key: 'vk_group',
    group: 'social',
    label: 'Группа ВКонтакте',
    hint: 'Адрес группы. Появится отдельной строкой «Группа» в контактах футера, адрес будет ссылкой',
    placeholder: 'vk.com/avizo_by',
  },
  {
    key: 'telegram_bot',
    group: 'social',
    label: 'Бот для входа через Telegram',
    hint: 'Username без @ - включает кнопку «Войти через Telegram». Токен этого же бота - в разделе «Telegram-канал» выше. Пусто - кнопки нет',
    placeholder: 'avizo_by_login_bot',
  },
  {
    key: 'turnstile_site_key',
    group: 'social',
    label: 'Капча Cloudflare Turnstile',
    hint: 'Публичный Site Key из панели Cloudflare. Включает проверку на робота при входе и регистрации. Секретный ключ вводится в Supabase, в разделе Authentication - Bot and Abuse Protection. Пусто - капчи нет',
    placeholder: '0x4AAAAAAA...',
  },
  { key: 'address', group: 'contacts', label: 'Адрес', hint: 'Город, улица, офис - по желанию', placeholder: 'Минск, ул. Немига 5' },
  { key: 'working_hours', group: 'contacts', label: 'Часы работы', hint: 'Например, пн-пт 9:00-18:00', placeholder: 'пн-пт 9:00-18:00' },
  {
    key: 'footer_note',
    group: 'footer',
    label: 'Строка внизу',
    hint: 'Мелкий текст справа в нижней полосе',
    placeholder: 'Объявления публикуют пользователи. Мы не берём комиссию за просмотры.',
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

