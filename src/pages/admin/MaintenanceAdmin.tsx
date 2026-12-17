import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { clearSiteSettingsCache } from '../../hooks/useSiteSettings'
import { errorMessage, fetchSiteSettings, saveSiteSettings } from '../../lib/queries'
import { cn } from '../../lib/utils'

export function MaintenanceAdmin() {
  const { show } = useToast()
  const [on, setOn] = useState(false)
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchSiteSettings()
      .then((data) => {
        if (!active || !data) return
        setOn(Boolean(data.maintenance_on))
        setText(data.maintenance_text ?? '')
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
      await saveSiteSettings({ maintenance_on: on, maintenance_text: text.trim() || null })
      clearSiteSettingsCache()
      show(on ? 'Режим технических работ включён' : 'Режим технических работ выключен', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="skeleton h-40 rounded-2xl" />

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-bold text-slate-900">Технические работы</h2>
          <p className="mt-1 max-w-xl text-[14.5px] leading-relaxed text-slate-500">
            Когда режим включён, посетители видят только заглушку. Вы как администратор видите сайт
            как обычно, сверху появляется жёлтая полоска. Парсер и база работают без остановки.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOn((prev) => !prev)}
          aria-pressed={on}
          className={cn(
            'relative h-8 w-14 shrink-0 rounded-full transition-colors',
            on ? 'bg-rose-500' : 'bg-slate-200',
          )}
        >
          <span
            className={cn(
              'absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all',
              on ? 'left-7' : 'left-1',
            )}
          />
        </button>
      </div>

      <div className={cn('mt-4 rounded-xl px-3.5 py-2.5 text-[14.5px] font-semibold',
        on ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700')}>
        {on ? 'Сейчас сайт закрыт для посетителей' : 'Сейчас сайт открыт для всех'}
      </div>

      <label className="mt-4 block">
        <span className="text-[14.5px] font-semibold text-slate-800">Текст на странице</span>
        <span className="mt-0.5 block text-[13px] text-slate-400">
          Показывается под заголовком. Пусто - будет «Обычно это занимает 15-30 минут»
        </span>
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Обычно это занимает 15-30 минут"
          className="field mt-2"
        />
      </label>

      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="btn-primary mt-4 inline-flex items-center gap-2 px-5"
      >
        {saving && <Loader2 size={15} className="animate-spin" />}
        Сохранить
      </button>
    </div>
  )
}
