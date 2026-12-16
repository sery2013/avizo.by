import { useEffect, useState } from 'react'
import { Eye, EyeOff, Loader2, Search, Send, Share2, Sparkles } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { AI_MODELS } from '../../lib/types'
import type { AiSettings } from '../../lib/types'
import { errorMessage, fetchAiSettings, saveAiSettings } from '../../lib/queries'
import { cn, formatDateShort } from '../../lib/utils'
import { Toggle } from './shared'


const asText = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback)

const normalize = (data: Partial<AiSettings> | null): AiSettings => ({
  openrouter_api_key: asText(data?.openrouter_api_key),
  openrouter_model: asText(data?.openrouter_model) || AI_MODELS[0],
  vk_service_token: asText(data?.vk_service_token),
  vk_group_token: asText(data?.vk_group_token),
  vk_group_id: asText(data?.vk_group_id),
  vk_group_posting: Boolean(data?.vk_group_posting),
  vk_user_token: asText(data?.vk_user_token),
  vk_app_id: asText(data?.vk_app_id),
  vk_user_token_at: typeof data?.vk_user_token_at === 'string' ? data.vk_user_token_at : null,
  telegram_channels: asText(data?.telegram_channels),
  updated_at: asText(data?.updated_at),
})


export function AiSettingsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<AiSettings>(EMPTY_AI)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [showVk, setShowVk] = useState(false)
  const [showVkGroup, setShowVkGroup] = useState(false)
  const [showVkUser, setShowVkUser] = useState(false)
  const [savedUserToken, setSavedUserToken] = useState('')

  useEffect(() => {
    let active = true
    fetchAiSettings()
      .then((data) => {
        if (!active || !data) return
        setForm(normalize(data))
        setSavedUserToken(asText(data.vk_user_token))
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const update = <K extends keyof AiSettings>(key: K, value: AiSettings[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const save = async () => {
    setSaving(true)
    const userToken = asText(form.vk_user_token).trim()
    try {
      await saveAiSettings({
        openrouter_api_key: asText(form.openrouter_api_key).trim(),
        openrouter_model: asText(form.openrouter_model) || AI_MODELS[0],
        vk_service_token: asText(form.vk_service_token).trim(),
        vk_group_token: asText(form.vk_group_token).trim(),
        vk_group_id: asText(form.vk_group_id).trim().replace(/^-/, ''),
        vk_group_posting: Boolean(form.vk_group_posting),
        vk_user_token: userToken,
        vk_app_id: asText(form.vk_app_id).trim().replace(/\D/g, ''),
        ...(userToken !== savedUserToken
          ? { vk_user_token_at: userToken ? new Date().toISOString() : null }
          : {}),
        telegram_channels: asText(form.telegram_channels).trim(),
      })
      setSavedUserToken(userToken)
      show('Настройки парсера сохранены', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const vkAppId = asText(form.vk_app_id).trim().replace(/\D/g, '')
  const vkOauthUrl =
    'https://oauth.vk.com/authorize?client_id=' +
    (vkAppId || 'ID') +
    '&display=page&redirect_uri=' +
    encodeURIComponent('https://oauth.vk.com/blank.html') +
    '&scope=photos,wall&response_type=token&v=5.199'
  const userTokenAt = form.vk_user_token_at ? new Date(form.vk_user_token_at) : null
  const userTokenFresh = Boolean(userTokenAt && Date.now() - userTokenAt.getTime() < 24 * 60 * 60 * 1000)
  const userTokenState = !asText(form.vk_user_token).trim()
    ? { text: 'Ключ для фото не задан, посты идут текстом со ссылкой.', tone: 'text-slate-400' }
    : userTokenFresh && userTokenAt
      ? { text: `Ключ обновлен ${formatDateShort(form.vk_user_token_at ?? '')}, действует около суток.`, tone: 'text-emerald-600' }
      : { text: 'Ключ старше суток или дата обновления неизвестна. Фото загружаться не будут, обнови ключ по инструкции.', tone: 'text-amber-600' }

  const vkGroupReady = Boolean(asText(form.vk_group_token).trim() && asText(form.vk_group_id).trim())
  const vkGroupState = !vkGroupReady
    ? 'Не хватает ключа сообщества или id группы'
    : form.vk_group_posting
      ? 'Готово: публикация включена'
      : 'Готово: публикация выключена'

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-56 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Автопарсер объявлений</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Скрипт каждые 2 часа собирает свежие объявления из Onliner, Realt, Domovita, Telegram, VK и досок, а
          нейросеть разбирает посты и отбрасывает риелторов и посуточную аренду. Ключи хранятся в базе: их
          читает только скрипт и админ.
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
          Без ключа OpenRouter текстовые источники пропускаются: посты из Telegram и VK без модели не разобрать.
          Объявления с площадок разбираются правилами и без ключа.
        </p>
      </div>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Sparkles size={16} className="text-brand-600" />
          Нейросеть
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Ключ и модель OpenRouter. Модель нужна для постов из соцсетей и переписывания описаний.
        </p>
        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Ключ OpenRouter</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type={showKey ? 'text' : 'password'}
                value={form.openrouter_api_key}
                onChange={(event) => update('openrouter_api_key', event.target.value)}
                placeholder="sk-or-v1-…"
                autoComplete="off"
                className="field flex-1 font-mono text-[12px]"
              />
              <button
                type="button"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? 'Скрыть ключ' : 'Показать ключ'}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200"
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <span className="mt-1 block text-[11px] text-slate-400">Начинается с sk-or-v1-…</span>
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Модель</span>
            <select
              value={form.openrouter_model}
              onChange={(event) => update('openrouter_model', event.target.value)}
              className="field mt-1 w-full"
            >
              {AI_MODELS.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] text-slate-400">
              Чем дешевле модель, тем меньше расход за прогон
            </span>
          </label>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Search size={16} className="text-brand-600" />
          ВКонтакте: сбор объявлений
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Сервисный ключ приложения ВК. По нему парсер ищет свежие посты в открытых группах. Без ключа источник
          ВКонтакте пропускается.
        </p>
        <label className="mt-3 block">
          <span className="text-[11.5px] font-semibold text-slate-600">Сервисный ключ</span>
          <div className="mt-1 flex items-center gap-2">
            <input
              type={showVk ? 'text' : 'password'}
              value={form.vk_service_token}
              onChange={(event) => update('vk_service_token', event.target.value)}
              placeholder="vk1.a…"
              autoComplete="off"
              className="field flex-1 font-mono text-[12px]"
            />
            <button
              type="button"
              onClick={() => setShowVk((value) => !value)}
              aria-label={showVk ? 'Скрыть ключ' : 'Показать ключ'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200"
            >
              {showVk ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <span className="mt-1 block text-[11px] text-slate-400">
            Этот ключ только для чтения. Публиковать с ним нельзя, для постов нужен ключ сообщества ниже.
          </span>
        </label>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Share2 size={16} className="text-brand-600" />
          ВКонтакте: публикация в группу
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Парсер сам выкладывает новые объявления на стену вашей группы: до 3 постов за прогон, с паузой между
          постами. Это около 36 постов в сутки, лимит ВК в 50 не превышается. Фото в посте появляется, только
          если заполнен личный ключ для фото: ВК выдает такой ключ на сутки, поэтому его нужно обновлять.
        </p>
        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Ключ сообщества</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type={showVkGroup ? 'text' : 'password'}
                value={form.vk_group_token}
                onChange={(event) => update('vk_group_token', event.target.value)}
                placeholder="vk1.a…"
                autoComplete="off"
                className="field flex-1 font-mono text-[12px]"
              />
              <button
                type="button"
                onClick={() => setShowVkGroup((value) => !value)}
                aria-label={showVkGroup ? 'Скрыть ключ' : 'Показать ключ'}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200"
              >
                {showVkGroup ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <span className="mt-1 block text-[11px] text-slate-400">
              Создается в настройках сообщества, раздел «Работа с API». Нужны права на управление сообществом и
              на фотографии.
            </span>
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">ID группы</span>
            <input
              value={form.vk_group_id}
              onChange={(event) => update('vk_group_id', event.target.value.replace(/\D/g, ''))}
              placeholder="123456789"
              inputMode="numeric"
              className="field mt-1 w-full"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              Только цифры, без минуса. Взять можно в настройках сообщества или из адреса стены группы.
            </span>
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Ключ пользователя для фото</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type={showVkUser ? 'text' : 'password'}
                value={form.vk_user_token}
                onChange={(event) => update('vk_user_token', event.target.value)}
                placeholder="Необязательно"
                autoComplete="off"
                className="field flex-1 font-mono text-[12px]"
              />
              <button
                type="button"
                onClick={() => setShowVkUser((value) => !value)}
                aria-label={showVkUser ? 'Скрыть ключ' : 'Показать ключ'}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200"
              >
                {showVkUser ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <span className="mt-1 block text-[11px] text-slate-400">
              Необязательно. ВК выдает такой ключ на 24 часа, поэтому фото работают только пока ключ свежий.
              Без ключа пост уходит текстом со ссылкой: заголовок, город, цена и ссылка на карточку.
            </span>
          </label>
          <p className={cn('text-[11.5px] font-semibold', userTokenState.tone)}>{userTokenState.text}</p>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">ID приложения ВК</span>
            <input
              value={form.vk_app_id}
              onChange={(event) => update('vk_app_id', event.target.value.replace(/\D/g, ''))}
              placeholder="1234567"
              inputMode="numeric"
              className="field mt-1 w-full"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              Нужен только для кнопки обновления ключа. Это ID приложения с dev.vk.com, не ключ и не ID группы.
            </span>
          </label>

          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <p className="text-[11.5px] font-bold text-slate-700">Как обновить ключ для фото</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Делается раз в сутки по четыре шага, занимает минуту.
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-slate-600">
              <li>Нажми кнопку ниже и разреши доступ своему аккаунту.</li>
              <li>В адресной строке найди access_token= и скопируй все до знака &.</li>
              <li>Вставь в поле «Ключ пользователя для фото» выше.</li>
              <li>Нажми «Сохранить настройки парсера».</li>
            </ol>
            <a
              href={vkOauthUrl}
              target="_blank"
              rel="noreferrer"
              className={cn(
                'mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[11.5px] font-semibold text-brand-700 ring-1 ring-slate-200',
                !vkAppId && 'pointer-events-none opacity-50',
              )}
            >
              Открыть страницу ВК
            </a>
            {!vkAppId && (
              <p className="mt-1 text-[10.5px] text-amber-600">Сначала впиши ID приложения выше.</p>
            )}
          </div>

          <Toggle
            checked={form.vk_group_posting}
            onChange={(value) => update('vk_group_posting', value)}
            label="Публиковать новые объявления в группу"
            hint="До 3 постов за один прогон парсера, только новые карточки."
          />

          <p className={cn('text-[11.5px] font-semibold', vkGroupReady ? 'text-emerald-600' : 'text-amber-600')}>
            {vkGroupState}
          </p>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Send size={16} className="text-brand-600" />
          Telegram: каналы для сбора
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Из этих каналов парсер забирает посты с объявлениями. Публикация в свой канал настраивается отдельно,
          на вкладке «Уведомления».
        </p>
        <label className="mt-3 block">
          <span className="text-[11.5px] font-semibold text-slate-600">Ники каналов</span>
          <textarea
            value={form.telegram_channels}
            onChange={(event) => update('telegram_channels', event.target.value)}
            rows={3}
            placeholder="podslushano_mogilev, arenda_brest"
            className="field mt-1 resize-y font-mono text-[12px]"
          />
          <span className="mt-1 block text-[11px] text-slate-400">
            Через запятую, без собаки. Например: podslushano_mogilev, arenda_brest
          </span>
        </label>
      </section>

      <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary w-full">
        {saving ? <Loader2 size={16} className="animate-spin" /> : null}
        {saving ? 'Сохраняем…' : 'Сохранить настройки парсера'}
      </button>

      {form.updated_at && (
        <p className="text-center text-[11.5px] text-slate-400">
          Обновлено {formatDateShort(form.updated_at)}
        </p>
      )}
    </div>
  )
}

export const EMPTY_AI: AiSettings = {
  openrouter_api_key: '',
  openrouter_model: AI_MODELS[0],
  vk_service_token: '',
  vk_group_token: '',
  vk_group_id: '',
  vk_group_posting: false,
  vk_user_token: '',
  vk_app_id: '',
  vk_user_token_at: null,
  telegram_channels: '',
  updated_at: '',
}
