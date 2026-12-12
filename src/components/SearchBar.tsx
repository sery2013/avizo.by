import { Search, SlidersHorizontal, X } from 'lucide-react'
import { cn } from '../lib/utils'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onOpenFilters: () => void
  activeFilters: number
}

export function SearchBar({ value, onChange, placeholder, onOpenFilters, activeFilters }: SearchBarProps) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          enterKeyHint="search"
          className="w-full rounded-xl border border-transparent bg-white py-3 pl-10 pr-9 text-[14px] text-slate-900 shadow-sm ring-1 ring-slate-900/5 placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
        />
        {value && (
          <button
            type="button"
            aria-label="Очистить поиск"
            onClick={() => onChange('')}
            className="absolute right-2.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-slate-100 text-slate-500"
          >
            <X size={13} />
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onOpenFilters}
        aria-label="Фильтры"
        className={cn(
          'relative grid h-[46px] w-[46px] shrink-0 place-items-center rounded-xl shadow-sm ring-1 transition active:scale-95',
          activeFilters > 0
            ? 'bg-brand-600 text-white ring-brand-700/20'
            : 'bg-white text-slate-600 ring-slate-900/5',
        )}
      >
        <SlidersHorizontal size={18} />
        {activeFilters > 0 && (
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-white ring-2 ring-slate-50">
            {activeFilters}
          </span>
        )}
      </button>
    </div>
  )
}
