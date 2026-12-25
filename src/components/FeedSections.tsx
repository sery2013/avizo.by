import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Briefcase,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  House,
  LayoutGrid,
  Percent,
  Plus,
  Wrench,
} from 'lucide-react'
import { fetchListingCounts, type ListingCounts } from '../lib/queries'
import { cn, formatNumber } from '../lib/utils'
import { AdBanner } from './AdBanner'

interface NavChild {
  to: string
  label: string
  countKey: keyof ListingCounts
}

interface NavItem {
  label: string
  icon: typeof LayoutGrid
  key: keyof ListingCounts
  to?: string
  children?: NavChild[]
}

const ITEMS: NavItem[] = [
  { to: '/', label: 'Все', icon: LayoutGrid, key: 'total' },
  {
    label: 'Квартиры',
    icon: Building2,
    key: 'apartments',
    to: '/apartments',
    children: [
      { to: '/apartments', label: 'Все квартиры', countKey: 'apartments' },
      { to: '/sale', label: 'Продажа', countKey: 'sale' },
      { to: '/long-term', label: 'Длительная аренда', countKey: 'long' },
      { to: '/daily', label: 'На сутки', countKey: 'daily' },
    ],
  },
  {
    label: 'Дома',
    icon: House,
    key: 'houses',
    to: '/houses',
    children: [
      { to: '/houses', label: 'Все дома', countKey: 'houses' },
      { to: '/houses/sale', label: 'Продажа', countKey: 'housesSale' },
      { to: '/houses/long-term', label: 'Длительная аренда', countKey: 'housesLong' },
      { to: '/houses/daily', label: 'На сутки', countKey: 'housesDaily' },
    ],
  },
  { to: '/masters', label: 'Мастера', icon: Wrench, key: 'masters' },
  { to: '/services', label: 'Услуги', icon: Briefcase, key: 'services' },
  { to: '/services/vacancies', label: 'Вакансии', icon: BriefcaseBusiness, key: 'jobs' },
  { to: '/deals', label: 'Акции', icon: Percent, key: 'deals' },
]

const pathsOf = (item: NavItem) => [item.to, ...(item.children ?? []).map((child) => child.to)].filter(Boolean) as string[]

const isSame = (pathname: string, to: string) => pathname === to || (to !== '/' && pathname.startsWith(`${to}/`))

/** Разделы сайта слева от ленты: те же счётчики, что на главной. */
export function FeedSections() {
  const { pathname } = useLocation()
  const [counts, setCounts] = useState<ListingCounts | null>(null)
  const [open, setOpen] = useState<Record<string, boolean>>({})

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

  // Внутри раздела подменю раскрываем сами: иначе активный подраздел не видно.
  useEffect(() => {
    setOpen((prev) => {
      const next = { ...prev }
      for (const item of ITEMS) {
        if (item.children && item.children.some((child) => isSame(pathname, child.to))) next[item.label] = true
      }
      return next
    })
  }, [pathname])

  const toggle = (label: string) => setOpen((prev) => ({ ...prev, [label]: !prev[label] }))
  const isActive = (item: NavItem) => pathsOf(item).some((to) => isSame(pathname, to))

  return (
    <>
      <div className="no-scrollbar -mx-4 mb-3 flex flex-col gap-1.5 px-4 lg:hidden">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {ITEMS.map((item) => {
            const { to, label, icon: Icon, key, children } = item
            const active = isActive(item)
            const expanded = Boolean(children && open[label])
            const className = cn(
              'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[14px] font-semibold transition',
              active ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-900/5 active:scale-[.98]',
            )
            const counter = counts ? (
              <span className={cn('tabular-nums', active ? 'text-white/70' : 'text-slate-400')}>
                {formatNumber(counts[key])}
              </span>
            ) : null
            if (!children) {
              return (
                <Link key={label} to={to!} className={className}>
                  <Icon size={14} />
                  {label}
                  {counter}
                </Link>
              )
            }
            return (
              <button
                key={label}
                type="button"
                onClick={() => toggle(label)}
                aria-expanded={expanded}
                className={className}
              >
                <Icon size={14} />
                {label}
                {counter}
                <ChevronDown size={13} className={cn('transition', expanded && 'rotate-180')} />
              </button>
            )
          })}
        </div>
        {ITEMS.filter((item) => item.children && open[item.label]).map((item) => (
          <div key={item.label} className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {item.children!.map((child) => (
              <Link
                key={child.to}
                to={child.to}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold transition',
                  isSame(pathname, child.to)
                    ? 'bg-brand-100 text-brand-700'
                    : 'bg-white/80 text-slate-600 ring-1 ring-slate-900/5',
                )}
              >
                {child.label}
                {counts ? <span className="tabular-nums text-slate-400">{formatNumber(counts[child.countKey])}</span> : null}
              </Link>
            ))}
          </div>
        ))}
      </div>

      <div className="hidden lg:sticky lg:top-4 lg:flex lg:flex-col lg:gap-4">
        <div className="card p-3">
          <p className="px-2 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Разделы</p>
          <div className="flex flex-col">
            {ITEMS.map((item) => {
              const { label, icon: Icon, key, to, children } = item
              const active = isActive(item)
              const expanded = Boolean(children && open[label])
              const rowClass = cn(
                'flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-[14.5px] font-medium transition',
                active ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50',
              )
              const iconClass = cn(
                'grid h-7 w-7 shrink-0 place-items-center rounded-[9px]',
                active ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500',
              )
              const badge = counts ? (
                <span
                  className={cn(
                    'shrink-0 rounded-full px-1.5 py-0.5 text-[12px] font-semibold tabular-nums',
                    active ? 'bg-white text-brand-700' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {formatNumber(counts[key])}
                </span>
              ) : null

              if (!children) {
                return (
                  <Link key={label} to={to!} className={rowClass}>
                    <span className={iconClass}>
                      <Icon size={15} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {badge}
                  </Link>
                )
              }

              return (
                <div key={label}>
                  <button type="button" onClick={() => toggle(label)} aria-expanded={expanded} className={rowClass}>
                    <span className={iconClass}>
                      <Icon size={15} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                    {badge}
                    <ChevronDown
                      size={15}
                      className={cn('shrink-0 text-slate-400 transition-transform', expanded && 'rotate-180')}
                    />
                  </button>
                  {expanded && (
                    <div className="mb-1 ml-[22px] mt-0.5 flex flex-col border-l border-slate-200 pl-2">
                      {children.map((child) => (
                        <Link
                          key={child.to}
                          to={child.to}
                          className={cn(
                            'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] font-medium transition',
                            isSame(pathname, child.to)
                              ? 'text-brand-700'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate">{child.label}</span>
                          {counts ? (
                            <span className="shrink-0 tabular-nums text-[12px] font-semibold text-slate-400">
                              {formatNumber(counts[child.countKey])}
                            </span>
                          ) : null}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div className="promo-card group rounded-[20px] p-4 text-white shadow-[0_24px_48px_-28px_rgba(79,70,229,0.8)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_30px_60px_-24px_rgba(79,70,229,0.85)]">
          <p className="text-[18px] font-extrabold leading-tight">Есть что предложить городу?</p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-white/80">
            Разместите объявление за пару минут - его увидят соседи по городу.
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
