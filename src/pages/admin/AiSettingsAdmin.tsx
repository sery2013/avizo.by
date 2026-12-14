import { useEffect, useState } from 'react'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { AI_MODELS } from '../../lib/types'
import type { AiSettings } from '../../lib/types'
import { errorMessage, fetchAiSettings, saveAiSettings } from '../../lib/queries'
import { formatDateShort } from '../../lib/utils'


export function AiSettingsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<AiSettings>(EMPTY_AI)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [showVk, setShowVk] = useState(false)

  useEffect(() => {
    let active = true
    fetchAiSettings()
      .then((data) => {
        if (active && data) setForm({ ...EMPTY_AI, ...data })
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const update = (key: keyof AiSettings, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const save = async () => {
    setSaving(true)
    try {
      await saveAiSettings({
        openrouter_api_key: form.openrouter_api_key.trim(),
        openrouter_model: form.openrouter_model,
        vk_service_token: form.vk_service_token.trim(),
        telegram_channels: form.telegram_channels.trim(),
      })
      show('Настройки парсера сохранены', 'success')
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
        <div className="skeleton h-56 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Автопарсер объявлений</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Скрипт каждые 30 минут собирает свежие объявления из Onliner, Realt, Telegram, VK и досок, а нейросеть
          отбрасывает риелторов и посуточную аренду. Ключи хранятся в базе: их читает только скрипт и админ.
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
          Без ключа OpenRouter парсер работает в упрощённом режиме: публикует только Onliner и Realt с готовыми
          данными, текстовые источники пропускает.
        </p>
      </div>

      <div className="card divide-y divide-slate-100">
        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">OpenRouter API key</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">Начинается с sk-or-v1-…</span>
          <div className="mt-2 flex gap-2">
            <input
              type={showKey ? 'text' : 'password'}
              value={form.openrouter_api_key}
              onChange={(event) => update('openrouter_api_key', event.target.value)}
              placeholder="sk-or-v1-…"
              autoComplete="off"
              className="field flex-1 font-mono text-[12.5px]"
            />
            <button
              type="button"
              onClick={() => setShowKey((value) => !value)}
              aria-label={showKey ? 'Скрыть ключ' : 'Показать ключ'}
              className="grid w-11 place-items-center rounded-xl bg-slate-100 text-slate-500"
            >
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">Модель</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">Чем дешевле модель, тем больше объявлений за прогон</span>
          <select
            value={form.openrouter_model}
            onChange={(event) => update('openrouter_model', event.target.value)}
            className="field mt-2"
          >
            {AI_MODELS.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
        </label>

        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">VK service token</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">
            Сервисный ключ приложения ВК. Без него ВКонтакте пропускается
          </span>
          <div className="mt-2 flex gap-2">
            <input
              type={showVk ? 'text' : 'password'}
              value={form.vk_service_token}
              onChange={(event) => update('vk_service_token', event.target.value)}
              placeholder="vk1.a…"
              autoComplete="off"
              className="field flex-1 font-mono text-[12.5px]"
            />
            <button
              type="button"
              onClick={() => setShowVk((value) => !value)}
              aria-label={showVk ? 'Скрыть ключ' : 'Показать ключ'}
              className="grid w-11 place-items-center rounded-xl bg-slate-100 text-slate-500"
            >
              {showVk ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">Telegram-каналы</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">
            Ники через запятую, без @. Например: podslushano_mogilev, arenda_brest
          </span>
          <textarea
            value={form.telegram_channels}
            onChange={(event) => update('telegram_channels', event.target.value)}
            rows={3}
            className="field mt-2 resize-y font-mono text-[12.5px]"
          />
        </label>
      </div>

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
  telegram_channels: '',
  updated_at: '',
}
