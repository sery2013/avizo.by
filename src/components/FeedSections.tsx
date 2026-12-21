import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Briefcase, BriefcaseBusiness, Building2, House, LayoutGrid, Percent, Plus, Wrench } from 'lucide-react'
import { fetchListingCounts, type ListingCounts } from '../lib/queries'
import { cn, formatNumber } from '../lib/utils'
import { AdBanner } from './AdBanner'

const ITEMS = [
  { to: '/', label: 'Все', icon: LayoutGrid, key: 'total' as const },
  { to: '/sale', label: 'Квартиры', icon: Building2, key: 'apartments' as const },
  { to: '/houses', label: 'Дома', icon: House, key: 'houses' as const },
  { to: '/masters', label: 'Мастера', icon: Wrench, key: 'masters' as const },
  { to: '/services', label: 'Услуги', icon: Briefcase, key: 'services' as const },
  { to: '/services/vacancies', label: 'Вакансии', icon: BriefcaseBusiness, key: 'jobs' as const },
  { to: '/deals', label: 'Акции', icon: Percent, key: 'deals' as const },
]

/** Разделы сайта слева от ленты: те же счётчики, что на главной. */
export function FeedSections() {
  const { pathname } = useLocation()
  const [counts, setCounts] = useState<ListingCounts | null>(null)

  useEffect(() => {
    let active = true
    fetchListingCounts()
      .then((value) => {
        if (active) setCounts(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const isActive = (to: string) => pathname === to || pathname.startsWith(`${to}/`)

  return (
    <>
      <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 lg:hidden">
        {ITEMS.map(({ to, label, icon: Icon, key }) => {
          const active = isActive(to)
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[14px] font-semibold transition',
                active
                  ? 'bg-brand-600 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-900/5 active:scale-[.98]',
              )}
            >
              <Icon size={14} />
              {label}
              {counts && <span className={cn('tabular-nums', active ? 'text-white/70' : 'text-slate-400')}>{formatNumber(counts[key])}</span>}
            </Link>
          )
        })}
      </div>

      <div className="hidden lg:sticky lg:top-4 lg:flex lg:flex-col lg:gap-4">
        <div className="card p-3">
          <p className="px-2 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Разделы</p>
          <div className="flex flex-col">
            {ITEMS.map(({ to, label, icon: Icon, key }) => {
              const active = isActive(to)
              return (
                <Link
                  key={to}
                  to={to}
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl px-2 py-2 text-[14.5px] font-medium transition',
                    active ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50',
                  )}
                >
                  <span
                    className={cn(
                      'grid h-7 w-7 shrink-0 place-items-center rounded-[9px]',
                      active ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {counts && (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 text-[12px] font-semibold tabular-nums',
                        active ? 'bg-white text-brand-700' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {formatNumber(counts[key])}
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        </div>

        <div className="promo-card group rounded-[20px] p-4 text-white shadow-[0_24px_48px_-28px_rgba(79,70,229,0.8)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_30px_60px_-24px_rgba(79,70,229,0.85)]">
          <p className="text-[18px] font-extrabold leading-tight">Есть что предложить городу?</p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-white/80">
            Разместите объявление за пару минут — его увидят соседи по городу.
          </p>
          <Link
            to="/new"
            className="promo-cta mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[14.5px] font-bold text-brand-700 transition hover:bg-white/90 group-hover:shadow-md active:scale-[.98]"
          >
            <Plus size={14} strokeWidth={2.8} />
            Подать объявление
          </Link>
        </div>

        <AdBanner slot="side" />
      </div>
    </>
  )
}
