import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

interface PaginationProps {
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
}

function pageWindow(page: number, pages: number): (number | 'gap')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1)

  const items: (number | 'gap')[] = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(pages - 1, page + 1)

  if (start > 2) items.push('gap')
  for (let current = start; current <= end; current += 1) items.push(current)
  if (end < pages - 1) items.push('gap')
  items.push(pages)
  return items
}

export function Pagination({ page, pageSize, total, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null

  const go = (next: number) => {
    if (next < 1 || next > pages || next === page) return
    onChange(next)
  }

  return (
    <nav aria-label="Постраничная навигация" className="flex flex-wrap items-center justify-center gap-1.5 py-5">
      <button
        type="button"
        onClick={() => go(page - 1)}
        disabled={page === 1}
        aria-label="Предыдущая страница"
        className="grid h-9 w-9 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition disabled:opacity-40"
      >
        <ChevronLeft size={17} />
      </button>

      {pageWindow(page, pages).map((item, index) =>
        item === 'gap' ? (
          <span key={`gap-${index}`} className="px-1 text-[15px] text-slate-400">
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => go(item)}
            aria-current={item === page ? 'page' : undefined}
            className={cn(
              'h-9 min-w-9 rounded-xl px-2.5 text-[15px] font-semibold transition',
              item === page
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 hover:text-slate-900',
            )}
          >
            {item}
          </button>
        ),
      )}

      <button
        type="button"
        onClick={() => go(page + 1)}
        disabled={page === pages}
        aria-label="Следующая страница"
        className="grid h-9 w-9 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition disabled:opacity-40"
      >
        <ChevronRight size={17} />
      </button>
    </nav>
  )
}
