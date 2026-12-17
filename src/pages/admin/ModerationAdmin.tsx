import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, ShieldCheck } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { StatsSkeleton } from '../../components/ui/Skeleton'
import {
  errorMessage,
  fetchModerationQueue,
  setModerationStatus,
  type ModerationItem,
  setListingActive,
} from '../../lib/queries'
import { cn } from '../../lib/utils'
import { CONTENT_PAGE_SIZE, Pager } from './shared'
import { listingPath } from '../../lib/slug'


export function ModerationAdmin() {
  const { show } = useToast()
  const [items, setItems] = useState<ModerationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await fetchModerationQueue())
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [show])

  useEffect(() => {
    void load()
  }, [load])

  const decide = async (item: ModerationItem, action: 'ok' | 'hide') => {
    setBusyId(item.id)
    try {
      if (action === 'hide') {
        await setModerationStatus(item.kind, item.id, 'spam')
        await setListingActive(item.kind, item.id, false)
        show('Объявление скрыто', 'success')
      } else {
        await setModerationStatus(item.kind, item.id, 'ok')
        show('Помечено как нормальное', 'success')
      }
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const flagged = items.filter((item) => item.ai_status && item.ai_status !== 'ok')
  const unchecked = items.filter((item) => !item.ai_status)
  const totalPages = Math.max(1, Math.ceil(items.length / CONTENT_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * CONTENT_PAGE_SIZE
  const visibleItems = items.slice(pageStart, pageStart + CONTENT_PAGE_SIZE)
  const allSelected = visibleItems.length > 0 && visibleItems.every((item) => selected.has(moderationKey(item)))

  const toggleOne = (key: string) => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleAll = () => {
    setSelected((previous) => {
      const next = new Set(previous)
      for (const item of visibleItems) {
        const key = moderationKey(item)
        if (allSelected) next.delete(key)
        else next.add(key)
      }
      return next
    })
  }

  const goToPage = (next: number) => {
    setPage(Math.min(Math.max(1, next), totalPages))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const applyBulk = async (action: 'ok' | 'hide') => {
    const targets = items.filter((item) => selected.has(moderationKey(item)))
    if (!targets.length) return
    setBulkBusy(true)
    try {
      for (const item of targets) {
        if (action === 'hide') {
          await setModerationStatus(item.kind, item.id, 'spam')
          await setListingActive(item.kind, item.id, false)
        } else {
          await setModerationStatus(item.kind, item.id, 'ok')
        }
      }
      show(action === 'hide' ? `Скрыто: ${targets.length}` : `Одобрено: ${targets.length}`, 'success')
      setSelected(new Set())
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBulkBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[16px] font-bold text-slate-900">Проверка объявлений</p>
        <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
          Модель проверяет новые объявления каждые полчаса и помечает подозрительные. Здесь - очередь на ручную
          проверку: {flagged.length} с замечаниями и {unchecked.length} ещё не проверенных.
        </p>

        {items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <label className="flex items-center gap-2 text-[14px] font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="h-4 w-4 rounded border-slate-300 accent-brand-600"
              />
              Выбрать на странице
            </label>
            <span className="text-[14px] text-slate-400">
              {pageStart + 1}-{pageStart + visibleItems.length} из {items.length} · выбрано: {selected.size}
            </span>
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => void applyBulk('ok')}
                disabled={bulkBusy || selected.size === 0}
                className="btn-soft px-3 py-1.5 text-[14px] disabled:opacity-40"
              >
                {bulkBusy ? <Loader2 size={13} className="animate-spin" /> : null}
                Одобрить выбранные
              </button>
              <button
                type="button"
                onClick={() => void applyBulk('hide')}
                disabled={bulkBusy || selected.size === 0}
                className="btn-primary px-3 py-1.5 text-[14px] disabled:opacity-40"
              >
                Скрыть выбранные
              </button>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <StatsSkeleton />
      ) : items.length === 0 ? (
        <div className="card p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
            <ShieldCheck size={22} />
          </div>
          <p className="mt-3 text-[16px] font-semibold text-slate-800">Очередь пуста</p>
          <p className="mt-1 text-[14.5px] text-slate-500">Все объявления проверены.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => (
            <div key={`${item.kind}-${item.id}`} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <input
                  type="checkbox"
                  checked={selected.has(moderationKey(item))}
                  onChange={() => toggleOne(moderationKey(item))}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-600"
                  aria-label="Выбрать объявление"
                />
                <div className="min-w-0 flex-1">
                  <Link to={listingPath(item.kind, item.id, item.title)} className="line-clamp-2 text-[15.5px] font-bold text-slate-900 hover:text-brand-700">
                    {item.title}
                  </Link>
                  <p className="mt-0.5 text-[14px] text-slate-500">
                    {item.kind === 'apartment' ? 'Квартира' : item.kind === 'service' ? 'Услуга' : 'Акция'} · {item.city}
                  </p>
                </div>
                <span
                  className={cn(
                    'chip shrink-0',
                    item.ai_status === 'suspect' && 'bg-amber-50 text-amber-700',
                    item.ai_status === 'spam' && 'bg-rose-50 text-rose-600',
                    item.ai_status === 'offtopic' && 'bg-violet-50 text-violet-700',
                    !item.ai_status && 'bg-slate-100 text-slate-500',
                  )}
                >
                  {item.ai_status === 'suspect'
                    ? 'подозрительное'
                    : item.ai_status === 'spam'
                      ? 'спам'
                      : item.ai_status === 'offtopic'
                        ? 'не тот раздел'
                        : 'не проверено'}
                </span>
              </div>

              {item.ai_reason && (
                <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[14.5px] leading-relaxed text-slate-600">
                  {item.ai_reason}
                </p>
              )}

              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void decide(item, 'ok')}
                  disabled={busyId === item.id}
                  className="btn-soft flex-1 py-2 text-[14.5px]"
                >
                  {busyId === item.id ? <Loader2 size={14} className="animate-spin" /> : 'Всё в порядке'}
                </button>
                <button
                  type="button"
                  onClick={() => void decide(item, 'hide')}
                  disabled={busyId === item.id}
                  className="btn-primary flex-1 py-2 text-[14.5px]"
                >
                  Скрыть
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && <Pager page={currentPage} total={totalPages} onChange={goToPage} />}
    </div>
  )
}

export const REPORT_REASONS: Record<string, string> = {
  scam: 'Мошенничество',
  wrong_data: 'Неверные данные',
  spam: 'Спам или дубль',
  no_answer: 'Автор не отвечает',
  other: 'Другое',
}

export const moderationKey = (item: ModerationItem) => `${item.kind}:${item.id}`
