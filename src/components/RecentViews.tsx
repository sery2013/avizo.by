import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { History, X } from 'lucide-react'
import { clearRecentViews, readRecentViews, type RecentView } from '../lib/recentViews'
import { listingPath } from '../lib/slug'
import { SafeImage } from './SafeImage'
import { KindTile } from './CompactEntryCard'

/** Блок «Вы смотрели»: локальная история, живёт только в этом браузере. */
export function RecentViews({ className }: { className?: string }) {
  const [rows, setRows] = useState<RecentView[]>([])

  useEffect(() => {
    setRows(readRecentViews())
  }, [])

  if (rows.length === 0) return null

  return (
    <section className={className}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-[17px] font-extrabold tracking-tight text-slate-900">
          <History size={17} className="text-slate-400" />
          Вы смотрели
        </h2>
        <button
          type="button"
          onClick={() => {
            clearRecentViews()
            setRows([])
          }}
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-400 transition hover:text-slate-600"
        >
          <X size={12} />
          Очистить
        </button>
      </div>
      <div className="no-scrollbar -mx-4 mt-2.5 flex gap-2.5 overflow-x-auto px-4 pb-1">
        {rows.map((row) => (
          <Link
            key={`${row.kind}-${row.id}`}
            to={listingPath(row.kind, row.id, row.title)}
            className="w-[178px] shrink-0 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5 transition hover:-translate-y-0.5"
          >
            <div className="relative h-[92px] w-full overflow-hidden bg-slate-100">
              {row.photo ? (
                <SafeImage src={row.photo} alt={row.title} className="h-full w-full object-cover" />
              ) : (
                <KindTile kind={row.kind} className="h-full w-full" />
              )}
            </div>
            <div className="px-2.5 py-2">
              <p className="line-clamp-1 text-[13.5px] font-bold leading-tight text-slate-800">{row.title}</p>
              <p className="mt-0.5 line-clamp-1 text-[12.5px] text-slate-500">{row.city}</p>
              <p className="mt-1 text-[13px] font-extrabold text-brand-700">{row.price}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
