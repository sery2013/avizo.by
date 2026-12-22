import { Clock, Search, TrendingUp } from 'lucide-react'
import { cn } from '../lib/utils'
import type { Suggestion } from '../lib/searchSuggest'

interface Props {
  items: Suggestion[]
  active: number
  onPick: (text: string) => void
  onHover: (index: number) => void
  onClearRecents: () => void
  className?: string
}

export function SuggestionPanel({ items, active, onPick, onHover, onClearRecents, className }: Props) {
  const recentsCount = items.filter((item) => item.recent).length

  return (
    <div
      role="listbox"
      className={cn(
        'absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-[320px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 text-left shadow-xl',
        className,
      )}
    >
      {recentsCount > 0 && (
        <div className="flex items-center justify-between px-2 py-1">
          <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-slate-400">
            Вы недавно искали
          </span>
          <button
            type="button"
            onPointerDown={(event) => {
              event.preventDefault()
              onClearRecents()
            }}
            className="text-[12.5px] font-semibold text-slate-400 transition hover:text-slate-600"
          >
            Очистить
          </button>
        </div>
      )}
      {items.map((item, index) => (
        <div key={`${item.recent ? 'recent' : 'phrase'}-${item.text}`}>
          {!item.recent && index === recentsCount && (
            <div className="flex items-center gap-1 px-2 pb-1 pt-2 text-[12.5px] font-semibold uppercase tracking-[0.06em] text-slate-400">
              <TrendingUp size={12} />
              Популярное
            </div>
          )}
          <button
            type="button"
            role="option"
            aria-selected={active === index}
            onPointerDown={(event) => {
              event.preventDefault()
              onPick(item.text)
            }}
            onMouseEnter={() => onHover(index)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-[15px] transition',
              active === index ? 'bg-brand-50 text-brand-800' : 'text-slate-700 hover:bg-slate-50',
            )}
          >
            {item.recent ? (
              <Clock size={15} className="shrink-0 text-slate-400" />
            ) : (
              <Search size={15} className="shrink-0 text-slate-400" />
            )}
            <span className="truncate">{item.text}</span>
          </button>
        </div>
      ))}
    </div>
  )
}
