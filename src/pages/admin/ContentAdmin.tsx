import { useCallback, useEffect, useState } from 'react'
import { ArrowUp, Building2, Eye, Loader2, Search, Sparkles, Wrench } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { RowSkeleton } from '../../components/ui/Skeleton'
import {
  bumpListing,
  deleteListing,
  errorMessage,
  fetchAllContent,
  promoteListing,
  setListingActive,
} from '../../lib/queries'
import type { FeedEntry } from '../../lib/types'
import { formatDateShort, plural } from '../../lib/utils'
import { CONTENT_PAGE_SIZE, Pager, kindOf, typeLabel } from './shared'


export function ContentAdmin() {
  const { show } = useToast()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 350)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debounced])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setEntries(await fetchAllContent(debounced))
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [debounced, show])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (id: string, action: () => Promise<void>, message: string) => {
    setBusyId(id)
    try {
      await action()
      show(message, 'success')
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(entries.length / CONTENT_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * CONTENT_PAGE_SIZE
  const visibleEntries = entries.slice(pageStart, pageStart + CONTENT_PAGE_SIZE)

  const goToPage = (next: number) => {
    setPage(Math.min(Math.max(1, next), totalPages))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по объявлениям, городам, категориям"
          className="field pl-10"
        />
      </div>

      <p className="mt-2.5 text-[12px] text-slate-500">
        {loading
          ? 'Загружаем…'
          : entries.length === 0
            ? '0 записей'
            : `${pageStart + 1}-${pageStart + visibleEntries.length} из ${entries.length} ${plural(entries.length, 'запись', 'записи', 'записей')}`}
      </p>

      <div className="mt-2.5 space-y-2.5">
        {loading ? (
          <RowSkeleton count={4} />
        ) : entries.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-[13px] text-slate-400">
            Ничего не найдено
          </p>
        ) : (
          visibleEntries.map((entry) => {
            const kind = kindOf(entry)
            const item = entry.item
            const busy = busyId === item.id
            const vipActive = item.is_promoted && (!item.promoted_until || new Date(item.promoted_until).getTime() > Date.now())
            return (
              <div key={`${entry.kind}-${item.id}`} className="card p-3">
                <div className="flex gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {item.photos?.[0] ? (
                      <img src={item.photos[0]} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-slate-300">
                        {entry.kind === 'service' ? <Wrench size={18} /> : <Building2 size={18} />}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-[13px] font-semibold text-slate-900">{item.title}</p>
                      <span className="chip shrink-0 bg-slate-100 text-slate-500">{typeLabel(entry)}</span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                      <span>{item.city} · {formatDateShort(item.created_at)}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Eye size={10} />
                        {item.views ?? 0}
                      </span>
                      {item.bumped_at && <span className="text-amber-600">поднято {formatDateShort(item.bumped_at)}</span>}
                      {!item.is_active && <span>· скрыто</span>}
                    </p>
                    {vipActive && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-600">
                        <Sparkles size={10} />
                        VIP до {item.promoted_until ? formatDateShort(item.promoted_until) : '-'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <select
                    disabled={busy}
                    defaultValue=""
                    onChange={(event) => {
                      const days = Number(event.target.value)
                      event.target.value = ''
                      if (!days) return
                      void act(item.id, () => promoteListing(kind, item.id, days), `Закреплено на ${days} дн.`)
                    }}
                    className="rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200"
                  >
                    <option value="">Закрепить в топе…</option>
                    {[7, 14, 30, 60, 90, 180, 365].map((days) => (
                      <option key={days} value={days}>
                        {days === 365 ? '1 год' : `${days} дней`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act(item.id, () => bumpListing(kind, item.id), 'Объявление поднято в ленте')}
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-100"
                  >
                    <ArrowUp size={11} />
                    Поднять
                  </button>
                  {vipActive && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act(item.id, () => promoteListing(kind, item.id, 0), 'VIP снят')}
                      className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
                    >
                      Снять закреп
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(
                        item.id,
                        () => setListingActive(kind, item.id, !item.is_active),
                        item.is_active ? 'Объявление скрыто' : 'Объявление восстановлено',
                      )
                    }
                    className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
                  >
                    {item.is_active ? 'Скрыть' : 'Показать'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(`Удалить «${item.title}» безвозвратно?`)) return
                      void act(item.id, () => deleteListing(kind, item.id), 'Объявление снято с публикации')
                    }}
                    className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600"
                  >
                    Удалить
                  </button>
                  {busy && <Loader2 size={14} className="mt-1 animate-spin text-slate-400" />}
                </div>
              </div>
            )
          })
        )}
      </div>

      {!loading && <Pager page={currentPage} total={totalPages} onChange={goToPage} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------


