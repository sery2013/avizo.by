import { useEffect, useState } from 'react'
import { Briefcase, BriefcaseBusiness, Building2, Home, LogIn, User, Wrench } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { fetchListingCounts, type ListingCounts } from '../lib/queries'
import { cn } from '../lib/utils'

const ITEMS = [
  { to: '/', label: 'Главная', icon: Home, end: true },
  { to: '/apartments', label: 'Квартиры', icon: Building2, end: false },
  { to: '/masters', label: 'Мастера', icon: Wrench, end: false },
  { to: '/services', label: 'Услуги', icon: Briefcase, end: false },
  { to: '/services/vacancies', label: 'Вакансии', icon: BriefcaseBusiness, end: false },
]

const COUNT_BY_PATH: Record<string, keyof ListingCounts> = {
  '/apartments': 'apartments',
  '/masters': 'masters',
  '/services': 'services',
  '/services/vacancies': 'jobs',
}

export function BottomNav() {
  const { user } = useAuth()
  const [counts, setCounts] = useState<ListingCounts | null>(null)
  const items = [
    ...ITEMS,
    { to: '/profile', label: user ? 'Профиль' : 'Войти', icon: user ? User : LogIn, end: false },
  ]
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
    <nav className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] border-t border-slate-200/80 bg-white/95 backdrop-blur-xl sm:max-w-[620px] md:max-w-[780px] lg:hidden">
      <div className="grid grid-cols-6 pb-safe pt-1.5">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'relative flex min-w-0 flex-col items-center gap-1 py-1.5 text-[12px] font-medium transition-colors',
                isActive ? 'text-brand-600' : 'text-slate-400 hover:text-slate-600',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'relative grid h-8 w-10 place-items-center rounded-full transition-colors',
                    isActive && 'bg-brand-50',
                  )}
                >
                  <Icon size={19} strokeWidth={isActive ? 2.4 : 2} />
                  {counts && COUNT_BY_PATH[to] && counts[COUNT_BY_PATH[to]] > 0 && (
                    <span className="absolute -right-0.5 -top-1 rounded-full bg-slate-900 px-1 py-px text-[10px] font-bold leading-none text-white">
                      {counts[COUNT_BY_PATH[to]]}
                    </span>
                  )}
                </span>
                <span className={cn('w-full truncate text-center', isActive && 'font-semibold')}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
