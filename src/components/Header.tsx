import { ChevronDown, Heart, LogIn, MapPin, MessageCircle, Plus, Search, User } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useBookmarks } from '../hooks/useBookmarks'
import { useCity } from '../hooks/useCity'
import { useUnreadMessages } from '../hooks/useUnreadMessages'
import { cityLabel } from '../lib/constants'
import { splitBrand, useSiteMeta } from '../lib/seo'
import { cn } from '../lib/utils'
import { ThemeToggle } from './ui/ThemeToggle'
import { NotificationsBell } from './NotificationsBell'
import { SuggestionPanel } from './SuggestionPanel'
import { addRecentSearch, clearRecentSearches, readRecentSearches } from '../lib/searchHistory'
import { buildSuggestions } from '../lib/searchSuggest'

export function Header({ onOpenCity }: { onOpenCity: () => void }) {
  const { city } = useCity()
  const { user } = useAuth()
  const unread = useUnreadMessages()
  const saved = useBookmarks().count
  const brand = splitBrand(useSiteMeta().name)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [suggestActive, setSuggestActive] = useState(-1)
  const [recents, setRecents] = useState<string[]>([])
  const searchRef = useRef<HTMLDivElement>(null)

  const suggestions = useMemo(() => buildSuggestions(query, recents), [query, recents])

  useEffect(() => {
    if (!suggestOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!searchRef.current?.contains(event.target as Node)) setSuggestOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [suggestOpen])

  const goSearch = (value: string) => {
    const q = value.trim()
    if (q) addRecentSearch(q)
    navigate(q ? `/apartments?q=${encodeURIComponent(q)}` : '/apartments')
  }

  const pickSuggestion = (text: string) => {
    setQuery(text)
    addRecentSearch(text)
    setRecents(readRecentSearches())
    setSuggestOpen(false)
    setSuggestActive(-1)
    goSearch(text)
  }

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    setSuggestOpen(false)
    goSearch(query)
  }

  return (
    <div className="flex items-center gap-2 px-4 pb-2 pt-3 lg:gap-3 lg:px-6">
      <NavLink
        to="/"
        onClick={(event) => {
          if (window.location.pathname === '/') {
            event.preventDefault()
            window.location.reload()
          }
        }}
        className="flex shrink-0 items-center gap-2.5"
      >
        <div className="logo-mark relative grid h-10 w-10 place-items-center rounded-[14px] bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M3 17.5 8.5 10l4 4.5L16 10l5 7.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="5.5" r="2.2" fill="currentColor" stroke="none" />
          </svg>
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-50" />
        </div>
        <div className="max-[479px]:hidden">
          <div className="truncate text-[20px] font-extrabold leading-none tracking-tight text-slate-900">
            <span className="logo-word">{brand.lead}</span>
            {brand.accent ? <span className="text-brand-600"> {brand.accent}</span> : null}
          </div>
        </div>
      </NavLink>

      <div ref={searchRef} className="relative ml-3 hidden min-w-0 flex-1 lg:block lg:max-w-[360px]">
        <form
          onSubmit={submitSearch}
          className="flex min-w-0 items-center gap-2 rounded-full bg-white py-2 pl-3.5 pr-2 shadow-sm ring-1 ring-slate-900/5 transition focus-within:ring-2 focus-within:ring-brand-200"
        >
          <Search size={16} className="shrink-0 text-slate-400" />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setSuggestOpen(true)
              setSuggestActive(-1)
            }}
            onFocus={() => {
              setRecents(readRecentSearches())
              setSuggestOpen(true)
            }}
            onPointerDown={() => {
              setRecents(readRecentSearches())
              setSuggestOpen(true)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && suggestions.length) {
                event.preventDefault()
                setSuggestOpen(true)
                setSuggestActive((prev) => (prev + 1) % suggestions.length)
              } else if (event.key === 'ArrowUp' && suggestions.length) {
                event.preventDefault()
                setSuggestActive((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1))
              } else if (event.key === 'Enter') {
                if (suggestActive >= 0 && suggestions[suggestActive]) {
                  event.preventDefault()
                  pickSuggestion(suggestions[suggestActive].text)
                }
              } else if (event.key === 'Escape') {
                setSuggestOpen(false)
                setSuggestActive(-1)
              }
            }}
            placeholder="Квартира, мастер, услуга…"
            aria-label="Поиск по объявлениям"
            role="combobox"
            aria-expanded={suggestOpen && suggestions.length > 0}
            aria-autocomplete="list"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </form>
        {suggestOpen && suggestions.length > 0 && (
          <SuggestionPanel
            items={suggestions}
            active={suggestActive}
            onPick={pickSuggestion}
            onHover={setSuggestActive}
            onClearRecents={() => {
              clearRecentSearches()
              setRecents([])
            }}
          />
        )}
      </div>

      <NavLink
        to="/profile"
        aria-label={user ? 'Профиль' : 'Войти'}
        className={({ isActive }) =>
          cn(
            'ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition active:scale-95',
            isActive && 'text-brand-700 ring-brand-200',
          )
        }
      >
        {user ? <User size={18} /> : <LogIn size={18} />}
      </NavLink>

      {user && (
        <>
        <NavLink
          to="/profile/bookmarks"
          title="Избранное"
          aria-label={`Избранное: ${saved}`}
          className={({ isActive }) =>
            cn(
              'inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-white px-2 text-[14px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition active:scale-95 max-[419px]:hidden',
              isActive && 'text-brand-700 ring-brand-200',
            )
          }
        >
          <Heart size={17} className="shrink-0" />
          <span className={cn('tabular-nums leading-none', saved > 0 ? 'text-brand-700' : 'text-slate-400')}>
            {saved > 99 ? '99+' : saved}
          </span>
        </NavLink>

        <NavLink
          to="/profile/messages"
          title="Сообщения"
          aria-label={unread > 0 ? `Сообщения: ${unread} новых` : 'Сообщения'}
          className={({ isActive }) =>
            cn(
              'inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-white px-2 text-[14px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition active:scale-95 max-[419px]:hidden',
              isActive && 'text-brand-700 ring-brand-200',
            )
          }
        >
          <MessageCircle size={17} className="shrink-0" />
          <span className={cn('tabular-nums leading-none', unread > 0 ? 'text-rose-600' : 'text-slate-400')}>
            {unread > 9 ? '9+' : unread}
          </span>
        </NavLink>
        <NotificationsBell />
        </>
      )}

      <div className="shrink-0">
        <ThemeToggle compact />
      </div>

      <button
        type="button"
        onClick={onOpenCity}
        className={cn(
          'flex max-w-[120px] shrink-0 items-center gap-1.5 overflow-hidden rounded-full bg-white py-2 pl-2.5 pr-2 text-[14px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-900/5 transition active:scale-[.98] min-[480px]:max-w-[150px] max-[419px]:max-w-[110px] max-[399px]:max-w-[96px] lg:max-w-[190px]',
          'lg:ml-2',
        )}
      >
        <MapPin size={14} className="shrink-0 text-brand-600 max-[419px]:hidden" />
        <span className="hidden min-w-0 truncate whitespace-nowrap min-[420px]:inline">{city}</span>
        <span className="min-w-0 truncate whitespace-nowrap min-[420px]:hidden">
          {city === 'Вся Беларусь' ? 'Беларусь' : cityLabel(city)}
        </span>
        <ChevronDown size={14} className="shrink-0 text-slate-400 max-[419px]:hidden" />
      </button>

      <Link
        to="/new"
        aria-label="Подать объявление"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-2.5 text-[14.5px] font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[.98] lg:h-10 lg:gap-2 lg:px-4 lg:text-[15.5px]"
      >
        <Plus size={16} strokeWidth={2.8} className="shrink-0" />
        <span className="max-[639px]:hidden lg:hidden">Подать</span>
        <span className="hidden lg:inline">Подать объявление</span>
      </Link>
    </div>
  )
}
