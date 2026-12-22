import { Copy, Loader2, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../../hooks/useToast'
import { copyText } from '../../lib/clipboard'
import { deleteReportTemplate, fetchReportTemplates, saveReportTemplate } from '../../lib/reports'
import type { ReportTemplate } from '../../lib/types'

type Draft = { id: string; title: string; body: string }

const NEW_ID = 'new'

export function ReportTemplatesEditor() {
  const { show } = useToast()
  const [items, setItems] = useState<Draft[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  const load = useCallback(async () => {
    const templates = await fetchReportTemplates()
    setItems(
      templates.map((template: ReportTemplate) => ({ id: template.id, title: template.title, body: template.body })),
    )
  }, [])

  useEffect(() => {
    if (open) void load()
  }, [open, load])

  const patch = (id: string, field: 'title' | 'body', value: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)))
  }

  const save = async (item: Draft) => {
    if (!item.title.trim() || !item.body.trim()) {
      show('Заполните название и текст', 'error')
      return
    }
    setBusyId(item.id)
    try {
      await saveReportTemplate({ id: item.id === NEW_ID ? undefined : item.id, title: item.title, body: item.body })
      await load()
      show('Шаблон сохранён', 'success')
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось сохранить', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (id: string) => {
    if (id === NEW_ID) {
      setItems((prev) => prev.filter((item) => item.id !== id))
      return
    }
    setBusyId(id)
    try {
      await deleteReportTemplate(id)
      setItems((prev) => prev.filter((item) => item.id !== id))
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось удалить', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="card p-4">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between"
      >
        <span className="text-[15px] font-bold text-slate-900">Шаблоны ответов</span>
        <span className="text-[13px] font-semibold text-brand-700">{open ? 'Свернуть' : 'Открыть'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl bg-slate-50 p-2.5">
              <input
                value={item.title}
                onChange={(event) => patch(item.id, 'title', event.target.value)}
                placeholder="Название кнопки"
                className="w-full rounded-lg bg-white px-2.5 py-1.5 text-[14px] font-semibold text-slate-900 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
              <textarea
                value={item.body}
                onChange={(event) => patch(item.id, 'body', event.target.value)}
                rows={2}
                placeholder="Текст ответа"
                className="mt-1.5 w-full resize-none rounded-lg bg-white px-2.5 py-1.5 text-[14px] text-slate-700 ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-200"
              />
              <div className="mt-1.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void save(item)}
                  disabled={busyId === item.id}
                  className="btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-[13px]"
                >
                  {busyId === item.id ? <Loader2 size={12} className="animate-spin" /> : null}
                  Сохранить
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyText(item.body)
                    show(ok ? 'Текст скопирован' : 'Не удалось скопировать', ok ? 'success' : 'error')
                  }}
                  className="btn-soft inline-flex items-center gap-1 px-2.5 py-1.5 text-[13px]"
                >
                  <Copy size={12} />
                  Копировать
                </button>
                <button
                  type="button"
                  onClick={() => void remove(item.id)}
                  disabled={busyId === item.id}
                  className="btn-soft inline-flex items-center gap-1 px-2.5 py-1.5 text-[13px]"
                >
                  <Trash2 size={12} />
                  Удалить
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, { id: NEW_ID, title: '', body: '' }])}
            className="btn-soft inline-flex items-center gap-1 px-3 py-2 text-[13.5px]"
          >
            <Plus size={14} />
            Добавить шаблон
          </button>
        </div>
      )}
    </div>
  )
}
