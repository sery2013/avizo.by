import { useEffect, useMemo, useRef, useState } from 'react'
import { Clock, Search, SlidersHorizontal, TrendingUp, X } from 'lucide-react'
import { cn } from '../lib/utils'
import { categoriesForTab } from '../lib/constants'
import type { TabKey } from '../lib/types'
import { addRecentSearch, clearRecentSearches, readRecentSearches } from '../lib/searchHistory'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  placeholder: string
  onOpenFilters: () => void
  activeFilters: number
  tab?: TabKey
  onSubmit?: () => void
}

const HOME_PHRASES = ['посуточно', 'мебель', 'собственник', 'у метро', 'длительный срок', 'студия', 'ремонт', 'животные']

function popularPhrases(tab: TabKey | undefined): string[] {
  if (tab === 'masters' || tab === 'services' || tab === 'deals') {
    return categoriesForTab(tab).slice(0, 6).map((category) => category.label)
  }
  return HOME_PHRASES
}

export function SearchBar({
  value,
  onChange,
  placeholder,
  onOpenFilters,
  activeFilters,
  tab,
  onSubmit,
}: SearchBarProps) {
  const [open, setOpen] = useState(false)
  const [recents, setRecents] = useState<string[]>([])
  const [active, setActive] = useState(-1)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const query = value.trim().toLowerCase()

  const filteredRecents = useMemo(
    () => recents.filter((item) => !query || item.toLowerCase().includes(query)).slice(0, 4),
    [recents, query],
  )
  const filteredPhrases = useMemo(
    () =>
      popularPhrases(tab)
        .filter((phrase) => (!query || phrase.toLowerCase().includes(query)) && !filteredRecents.includes(phrase))
        .slice(0, 6),
    [tab, query, filteredRecents],
  )

  const items = [
    ...filteredRecents.map((text) => ({ text, recent: true })),
    ...filteredPhrases.map((text) => ({ text, recent: false })),
  ]

  const pick = (text: string) => {
    onChange(text)
    addRecentSearch(text)
    setRecents(readRecentSearches())
    setOpen(false)
    setActive(-1)
    onSubmit?.()
  }

  const showPanel = open && items.length > 0

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1" ref={wrapRef}>
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => {
            setRecents(readRecentSearches())
            setOpen(true)
          }}
          onPointerDown={() => {
            setRecents(readRecentSearches())
            setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && items.length) {
              event.preventDefault()
              setOpen(true)
              setActive((prev) => (prev + 1) % items.length)
            } else if (event.key === 'ArrowUp' && items.length) {
              event.preventDefault()
              setActive((prev) => (prev <= 0 ? items.length - 1 : prev - 1))
            } else if (event.key === 'Enter') {
              if (active >= 0 && items[active]) {
                pick(items[active].text)
              } else {
                addRecentSearch(value)
                setRecents(readRecentSearches())
                setOpen(false)
                onSubmit?.()
              }
            } else if (event.key === 'Escape') {
              setOpen(false)
              setActive(-1)
            }
          }}
          placeholder={placeholder}
          enterKeyHint="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-autocomplete="list"
          className="w-full rounded-xl border border-transparent bg-white py-3 pl-10 pr-9 text-[16px] text-slate-900 shadow-sm ring-1 ring-slate-900/5 placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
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

        {showPanel && (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 max-h-[320px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            {filteredRecents.length > 0 && (
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                  Вы недавно искали
                </span>
                <button
                  type="button"
                  onPointerDown={(event) => {
                    event.preventDefault()
                    clearRecentSearches()
                    setRecents([])
                  }}
                  className="text-[12.5px] font-semibold text-slate-400 transition hover:text-slate-600"
                >
                  Очистить
                </button>
              </div>
            )}
            {items.map((item, index) => (
              <div key={`${item.recent ? 'recent' : 'phrase'}-${item.text}`}>
                {!item.recent && index === filteredRecents.length && (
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
                    pick(item.text)
                  }}
                  onMouseEnter={() => setActive(index)}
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
          <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-amber-400 px-1 text-[12px] font-bold text-white ring-2 ring-slate-50">
            {activeFilters}
          </span>
        )}
      </button>
    </div>
  )
}
