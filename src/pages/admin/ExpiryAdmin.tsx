import { useCallback, useEffect, useState } from 'react'
import { Archive, CalendarClock, Loader2, RefreshCw } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import {
  archiveListings,
  errorMessage,
  fetchExpiringListings,
  renewListings,
  type ExpiringListing,
} from '../../lib/queries'
import { cn, formatPrice, unitLabel } from '../../lib/utils'
import { CONTENT_PAGE_SIZE, Pager } from './shared'

export function ExpiryAdmin() {
  const { show } = useToast()
  const [items, setItems] = useState<ExpiringListing[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true)
      try {
        const result = await fetchExpiringListings(targetPage, CONTENT_PAGE_SIZE)
        setItems(result.items)
        setTotal(result.total)
        setSelected(new Set())
      } catch (error) {
        show(errorMessage(error), 'error')
      } finally {
        setLoading(false)
      }
    },
    [show],
  )

  useEffect(() => {
    void load(page)
  }, [load, page])

  const totalPages = Math.max(1, Math.ceil(total / CONTENT_PAGE_SIZE))
  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id))

  const toggleOne = (id: string) => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)))
  }

  const run = async (action: 'renew' | 'archive', ids: string[]) => {
    if (!ids.length || busy) return
    setBusy(true)
    try {
      const affected =
        action === 'renew' ? await renewListings(ids) : await archiveListings(ids)
      show(
        action === 'renew'
          ? `Продлено на 30 дней: ${affected}`
          : `Убрано в архив: ${affected}`,
        'success',
      )
      await load(page)
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16.5px] font-bold text-slate-900">Срок объявлений</h2>
            <p className="mt-1 text-[13.5px] leading-snug text-slate-500">
              Активные объявления, которые снимаются в ближайшие 30 дней. Продление добавляет
              30 дней, отклонение убирает объявление в архив.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load(page)}
            className="btn-soft inline-flex shrink-0 items-center gap-1.5 px-3 py-2 text-[13.5px]"
          >
            <RefreshCw size={14} className={cn(loading && 'animate-spin')} />
            Обновить
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="chip bg-slate-100 text-slate-600">всего {total}</span>
          <span className={cn('chip', selected.size > 0 ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500')}>
            выбрано {selected.size}
          </span>
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              disabled={!selected.size || busy}
              onClick={() => void run('renew', [...selected])}
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] disabled:opacity-40"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <CalendarClock size={14} />}
              Продлить выбранные
            </button>
            <button
              type="button"
              disabled={!selected.size || busy}
              onClick={() => void run('archive', [...selected])}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[13.5px] font-semibold text-rose-600 ring-1 ring-rose-200 disabled:opacity-40"
            >
              <Archive size={14} />
              В архив
            </button>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        {items.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2.5 border-b border-slate-100 px-4 py-2.5 text-[13px] font-semibold text-slate-500">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            Выбрать все на странице
          </label>
        )}

        {loading && (
          <div className="flex items-center gap-2 px-4 py-6 text-[14px] text-slate-500">
            <Loader2 size={16} className="animate-spin" />
            Загружаем сроки…
          </div>
        )}

        {!loading && items.length === 0 && (
          <p className="px-4 py-6 text-[13.5px] text-slate-500">
            Ничего не истекает в ближайшие 30 дней.
          </p>
        )}

        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-4 py-3">
              <input
                type="checkbox"
                checked={selected.has(item.id)}
                onChange={() => toggleOne(item.id)}
                className="h-4 w-4 shrink-0 rounded border-slate-300 text-brand-600"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-slate-900">{item.title}</p>
                <p className="mt-0.5 truncate text-[12.5px] text-slate-500">
                  {item.city} · {item.source ?? 'без источника'} ·{' '}
                  {formatPrice(item.price, unitLabel(item.priceUnit))}
                </p>
              </div>
              <span
                className={cn(
                  'chip shrink-0 font-bold',
                  item.daysLeft <= 7 ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-600',
                )}
              >
                <CalendarClock size={12} />
                {item.daysLeft} дн.
              </span>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run('renew', [item.id])}
                  className="rounded-lg bg-brand-600 px-2.5 py-1.5 text-[12.5px] font-bold text-white disabled:opacity-40"
                >
                  Продлить
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run('archive', [item.id])}
                  className="rounded-lg bg-white px-2.5 py-1.5 text-[12.5px] font-semibold text-rose-600 ring-1 ring-rose-200 disabled:opacity-40"
                >
                  В архив
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <Pager page={page} total={totalPages} onChange={setPage} />
    </div>
  )
}
