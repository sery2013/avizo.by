import { Briefcase, Building2, Home, Percent, User, Wrench } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cn } from '../lib/utils'

const ITEMS = [
  { to: '/', label: 'Главная', icon: Home, end: true },
  { to: '/apartments', label: 'Квартиры', icon: Building2, end: false },
  { to: '/masters', label: 'Мастера', icon: Wrench, end: false },
  { to: '/services', label: 'Услуги', icon: Briefcase, end: false },
  { to: '/deals', label: 'Акции', icon: Percent, end: false },
  { to: '/profile', label: 'Профиль', icon: User, end: false },
]

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[480px] border-t border-slate-200/80 bg-white/95 backdrop-blur-xl sm:max-w-[620px] md:max-w-[780px] lg:hidden">
      <div className="grid grid-cols-6 pb-safe pt-1.5">
        {ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'relative flex flex-col items-center gap-1 py-1.5 text-[10px] font-medium transition-colors',
                isActive ? 'text-brand-600' : 'text-slate-400 hover:text-slate-600',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'grid h-8 w-10 place-items-center rounded-full transition-colors',
                    isActive && 'bg-brand-50',
                  )}
                >
                  <Icon size={19} strokeWidth={isActive ? 2.4 : 2} />
                </span>
                <span className={cn(isActive && 'font-semibold')}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
