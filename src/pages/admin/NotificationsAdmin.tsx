import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { clearSiteSettingsCache } from '../../hooks/useSiteSettings'
import { playChime } from '../../lib/notify'
import type { SiteSettings } from '../../lib/types'
import { errorMessage, fetchSiteSettings, saveSiteSettings } from '../../lib/queries'
import { Toggle, EMPTY_SETTINGS } from './shared'


export function NotificationsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<SiteSettings>(EMPTY_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchSiteSettings()
      .then((data) => {
        if (active && data) setForm({ ...EMPTY_SETTINGS, ...data })
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const save = async (patch: Partial<SiteSettings>, message: string) => {
    setSaving(true)
    try {
      await saveSiteSettings(patch)
      clearSiteSettingsCache()
      show(message, 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (key: 'notify_sound_enabled' | 'notify_popup_enabled', value: boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    await save({ [key]: value } as Partial<SiteSettings>, value ? 'Включено' : 'Выключено')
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
        <p className="flex items-center gap-1.5 text-[14px] font-bold text-slate-900">
          <Bell size={15} className="text-brand-600" />
          Уведомления о сообщениях
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Когда пользователю пишут по объявлению, сообщение приходит в реальном времени - без перезагрузки
          страницы. Звук и всплывающая подсказка включаются здесь.
        </p>
      </div>

      <div className="card divide-y divide-slate-100">
        <Toggle
          checked={form.notify_sound_enabled}
          onChange={(value) => void toggle('notify_sound_enabled', value)}
          label="Звук нового сообщения"
          hint="Короткий сигнал в браузере, как в соцсетях. Звук включается после первого клика по сайту - так требуют браузеры."
        />
        <Toggle
          checked={form.notify_popup_enabled}
          onChange={(value) => void toggle('notify_popup_enabled', value)}
          label="Всплывающая подсказка"
          hint="Небольшое уведомление внизу экрана с текстом сообщения."
        />
      </div>

      <div className="card p-4">
        <p className="text-[12.5px] font-bold text-slate-800">Как это работает</p>
        <ul className="mt-1.5 space-y-1.5 text-[11.5px] leading-relaxed text-slate-500">
          <li>
            Доставка сообщений идёт через <b className="text-slate-700">Supabase Realtime</b> - это встроенный
            канал проекта, отдельные сервисы вроде Pusher не нужны: нет аккаунтов, ключей и оплаты.
          </li>
          <li>
            Pusher (и его аналоги) требует серверный секретный ключ, поэтому подключить его только из браузера
            нельзя. Если понадобится именно Pusher - нужен серверный посредник (Supabase Edge Function),
            это отдельная задача.
          </li>
          <li>Сообщения хранятся в базе и не теряются, даже если получатель был офлайн.</li>
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => playChime()}
            className="rounded-lg bg-slate-900 px-3 py-2 text-[11.5px] font-semibold text-white"
          >
            Проверить звук
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void save(
                {
                  notify_sound_enabled: form.notify_sound_enabled,
                  notify_popup_enabled: form.notify_popup_enabled,
                },
                'Настройки уведомлений сохранены',
              )
            }
            className="rounded-lg bg-brand-600 px-3 py-2 text-[11.5px] font-semibold text-white disabled:opacity-60"
          >
            {saving ? 'Сохраняем…' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  )
}
