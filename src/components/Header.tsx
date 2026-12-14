import { useEffect, useState } from 'react'
import { Briefcase, Building2, ChevronDown, Home, LogIn, MapPin, MessageCircle, Percent, Plus, User, Wrench } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useCity } from '../hooks/useCity'
import { useUnreadMessages } from '../hooks/useUnreadMessages'
import { fetchListingCounts, type ListingCounts } from '../lib/queries'
import { splitBrand, useSiteMeta } from '../lib/seo'
import { cn } from '../lib/utils'
import { ThemeToggle } from './ui/ThemeToggle'

const COUNT_BY_KEY: Record<string, keyof ListingCounts> = {
  home: 'apartments',
  masters: 'masters',
  services: 'services',
  deals: 'deals',
}

const DESKTOP_ITEMS = [
  { key: 'index', label: 'Главная', path: '/', icon: Home },
  { key: 'home', label: 'Квартиры', path: '/apartments', icon: Building2 },
  { key: 'masters', label: 'Мастера', path: '/masters', icon: Wrench },
  { key: 'services', label: 'Услуги', path: '/services', icon: Briefcase },
  { key: 'deals', label: 'Акции', path: '/deals', icon: Percent },
]

export function Header({ onOpenCity }: { onOpenCity: () => void }) {
  const { city } = useCity()
  const { user } = useAuth()
  const unread = useUnreadMessages()
  const profileItem = {
    key: 'profile',
    path: '/profile',
    label: user ? 'Профиль' : 'Войти',
    icon: user ? User : LogIn,
  }
  const brand = splitBrand(useSiteMeta().name)
  const [counts, setCounts] = useState<ListingCounts | null>(null)

  useEffect(() => {
    let active = true
    void fetchListingCounts()
      .then((value) => {
        if (active) setCounts(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="flex items-center gap-2 px-4 pb-2 pt-3 lg:gap-3 lg:px-6">
      <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
        <div className="relative grid h-10 w-10 place-items-center rounded-[14px] bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M3 17.5 8.5 10l4 4.5L16 10l5 7.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="5.5" r="2.2" fill="currentColor" stroke="none" />
          </svg>
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-50" />
        </div>
        <div className="max-[419px]:hidden">
          <div className="truncate text-[16px] font-extrabold leading-none tracking-tight text-slate-900">
            {brand.lead}
            {brand.accent ? <span className="text-brand-600"> {brand.accent}</span> : null}
          </div>
        </div>
      </NavLink>

      <nav className="ml-6 hidden items-center gap-0.5 lg:flex">
        {[...DESKTOP_ITEMS, profileItem].map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13.5px] font-semibold transition',
                isActive ? 'bg-white text-brand-700 shadow-sm ring-1 ring-slate-900/5' : 'text-slate-500 hover:text-slate-800',
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon size={15} className={isActive ? 'text-brand-600' : 'text-slate-400'} />
                {item.label}
                {counts && COUNT_BY_KEY[item.key] && counts[COUNT_BY_KEY[item.key]] > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums',
                      isActive ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {counts[COUNT_BY_KEY[item.key]]}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {user && (
        <NavLink
          to="/profile/messages"
          aria-label={unread > 0 ? `Сообщения: ${unread} новых` : 'Сообщения'}
          className={({ isActive }) =>
            cn(
              'relative ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition active:scale-95 lg:ml-4',
              isActive && 'text-brand-700 ring-brand-200',
            )
          }
        >
          <MessageCircle size={18} />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 grid min-w-[17px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-[17px] text-white ring-2 ring-slate-50">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </NavLink>
      )}

      <div className={cn('shrink-0', !user && 'ml-auto lg:ml-4')}>
        <ThemeToggle compact />
      </div>

      <button
        type="button"
        onClick={onOpenCity}
        className={cn(
          'flex max-w-[150px] shrink-0 items-center gap-1.5 rounded-full bg-white py-2 pl-2.5 pr-2 text-[12px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-900/5 transition active:scale-[.98] min-[400px]:max-w-[190px] min-[400px]:text-[12.5px]',
          'lg:ml-2',
        )}
      >
        <MapPin size={14} className="shrink-0 text-brand-600" />
        <span className="whitespace-nowrap">{city}</span>
        <ChevronDown size={14} className="shrink-0 text-slate-400" />
      </button>

      <Link
        to="/new"
        aria-label="Подать объявление"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-2.5 text-[12.5px] font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[.98] lg:h-10 lg:gap-2 lg:px-4 lg:text-[13.5px]"
      >
        <Plus size={16} strokeWidth={2.8} className="shrink-0" />
        <span className="max-[379px]:hidden lg:hidden">Подать</span>
        <span className="hidden lg:inline">Подать объявление</span>
      </Link>
    </div>
  )
}
