import { Component, useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  CalendarRange,
  Building2,
  CalendarClock,
  Eye,
  MousePointerClick,
  Star,
  TrendingUp,
  Users,
} from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { StatsSkeleton } from '../../components/ui/Skeleton'
import {
  errorMessage,
  fetchAdminStats,
  fetchAnalytics,
  fetchProfiles,
  type AdminStats,
  type AnalyticsPoint,
  type AnalyticsSummary,
} from '../../lib/queries'
import type { Profile } from '../../lib/types'
import { cn, formatDateShort, initials } from '../../lib/utils'
import { TAB_LABELS, BigStat, Pager } from './shared'

const PAGE_SIZE = 10


export function StatsAdmin() {
  const { show } = useToast()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cityPage, setCityPage] = useState(1)

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([fetchAdminStats(), fetchProfiles()])
      .then(([statsData, profilesData]) => {
        if (!active) return
        setStats(statsData)
        setProfiles(profilesData)
        setError(null)
      })
      .catch((loadError) => {
        if (active) {
          setError(errorMessage(loadError))
          show(errorMessage(loadError), 'error')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  if (loading) return <StatsSkeleton />

  if (error || !stats || !Array.isArray(stats.by_city)) {
    return (
      <div className="card p-5 text-center">
        <p className="text-[15.5px] font-semibold text-slate-800">Не удалось загрузить аналитику</p>
        <p className="mt-1 text-[14px] text-slate-500">{error}</p>
        <p className="mt-2 text-[13.5px] text-slate-400">
          Проверьте, что SQL-миграция применена: функция <code>admin_stats()</code>.
        </p>
      </div>
    )
  }

  const totalListings = stats.apartments + stats.services + stats.deals
  const maxCity = Math.max(1, ...stats.by_city.map((row) => row.count))
  const cityPages = Math.max(1, Math.ceil(stats.by_city.length / PAGE_SIZE))
  const citySafePage = Math.min(cityPage, cityPages)
  const cityRows = stats.by_city.slice((citySafePage - 1) * PAGE_SIZE, citySafePage * PAGE_SIZE)

  return (
    <div>
      <AnalyticsBoundary>
        <AnalyticsBlock />
      </AnalyticsBoundary>

      <div className="grid grid-cols-2 gap-2.5">
        <BigStat label="Объявления" value={totalListings} icon={<Building2 size={16} />} tone="bg-brand-50 text-brand-600" />
        <BigStat label="Пользователи" value={stats.users} icon={<Users size={16} />} tone="bg-emerald-50 text-emerald-600" />
        <BigStat label="Отзывы" value={stats.reviews} icon={<Star size={16} />} tone="bg-amber-50 text-amber-600" />
        <BigStat
          label="Клики по рекламе"
          value={stats.ad_clicks}
          icon={<MousePointerClick size={16} />}
          tone="bg-fuchsia-50 text-fuchsia-600"
        />
      </div>

      <div className="card mt-3 p-4">
        <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-slate-800">
          <TrendingUp size={15} className="text-brand-600" />
          Объявления по городам
        </h3>
        <div className="mt-3 space-y-2">
          {stats.by_city.length === 0 && <p className="text-[14px] text-slate-400">Пока нет активных объявлений</p>}
          {cityRows.map((row) => (
            <div key={row.city} className="flex items-center gap-2">
              <span className="w-24 shrink-0 truncate text-[13.5px] text-slate-600">{row.city}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500"
                  style={{ width: `${(row.count / maxCity) * 100}%` }}
                />
              </span>
              <span className="w-7 shrink-0 text-right text-[13px] font-semibold text-slate-500">{row.count}</span>
            </div>
          ))}
        </div>
        <Pager page={citySafePage} total={cityPages} onChange={setCityPage} />
      </div>

      <div className="card mt-3 p-4">
        <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-slate-800">
          <Users size={15} className="text-emerald-600" />
          Пользователи
        </h3>
        <div className="mt-2 divide-y divide-slate-50">
          {profiles.map((profile) => (
            <div key={profile.id} className="flex items-center gap-2.5 py-2.5">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />
              ) : (
                <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-[12.5px] font-bold text-slate-500">
                  {initials(profile.full_name, profile.email)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-semibold text-slate-800">
                  {profile.full_name || 'Без имени'}
                  {profile.is_admin && (
                    <span className="ml-1.5 rounded bg-slate-900 px-1 py-0.5 text-[11px] font-bold text-white">ADMIN</span>
                  )}
                </p>
                <p className="truncate text-[13px] text-slate-400">{profile.email}</p>
              </div>
              <span className="shrink-0 text-[12.5px] text-slate-400">{formatDateShort(profile.created_at)}</span>
            </div>
          ))}
          {profiles.length === 0 && <p className="py-3 text-[14px] text-slate-400">Пользователей пока нет</p>}
        </div>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[13px] text-slate-400">
        <CalendarClock size={12} />
        Данные обновляются при открытии вкладки
      </p>
    </div>
  )
}

export const ANALYTICS_PERIODS = [
  { key: '7', label: '7 дней', days: 7, bucket: 'day' as const },
  { key: '30', label: '30 дней', days: 30, bucket: 'day' as const },
  { key: '90', label: '90 дней', days: 90, bucket: 'week' as const },
  { key: 'month', label: 'Этот месяц', days: 0, bucket: 'day' as const },
  { key: 'year', label: 'Год', days: 365, bucket: 'month' as const },
  { key: 'all', label: 'Всё время', days: -1, bucket: 'month' as const },
]

export function analyticsRange(key: string): { from: Date; to: Date; bucket: 'day' | 'week' | 'month' } {
  const now = new Date()
  const to = new Date(now.getTime() + 60000)
  const period = ANALYTICS_PERIODS.find((entry) => entry.key === key) ?? ANALYTICS_PERIODS[1]

  if (period.key === 'month') {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to, bucket: 'day' }
  }
  if (period.key === 'all') {
    return { from: new Date(2025, 0, 1), to, bucket: 'month' }
  }
  const from = new Date(now)
  from.setDate(from.getDate() - (period.days - 1))
  from.setHours(0, 0, 0, 0)
  return { from, to, bucket: period.bucket }
}

export function bucketLabel(value: string, bucket: 'day' | 'week' | 'month'): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  if (bucket === 'month') {
    return date.toLocaleDateString('ru-RU', { month: 'short', year: '2-digit' })
  }
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
}

class AnalyticsBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="card p-4 text-[14px] text-slate-500">
          Не удалось показать аналитику. Остальная статистика ниже работает.
        </div>
      )
    }
    return this.props.children
  }
}

export function AnalyticsBlock() {
  const { show } = useToast()
  const [period, setPeriod] = useState('30')
  const [data, setData] = useState<AnalyticsSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [topPage, setTopPage] = useState(1)

  useEffect(() => {
    let active = true
    const { from, to, bucket } = analyticsRange(period)
    setLoading(true)
    setTopPage(1)
    fetchAnalytics(from, to, bucket)
      .then((result) => {
        if (!active) return
        setData(result)
        setError(null)
      })
      .catch((loadError) => {
        if (!active) return
        setError(errorMessage(loadError))
        show(errorMessage(loadError), 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [period, show])

  const totals = data?.totals
  const series = useMemo<AnalyticsPoint[]>(() => {
    if (!data) return []
    if (data.bucket !== 'day') return data.series
    const byDay = new Map(data.series.map((point) => [point.bucket.slice(0, 10), point]))
    const start = new Date(data.from)
    const end = new Date(data.to)
    const first = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
    const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate())
    const filled: AnalyticsPoint[] = []
    for (let ts = first; ts <= last; ts += 86400000) {
      const key = new Date(ts).toISOString().slice(0, 10)
      filled.push(
        byDay.get(key) ?? {
          bucket: new Date(ts).toISOString(),
          site_views: 0,
          listing_views: 0,
          contact_clicks: 0,
          visitors: 0,
        },
      )
    }
    return filled
  }, [data])
  const peak = Math.max(1, ...series.map((point) => Math.max(point.site_views, point.listing_views)))
  const bucket = data?.bucket ?? 'day'
  const topRows = data?.top_listings ?? []
  const topPages = Math.max(1, Math.ceil(topRows.length / PAGE_SIZE))
  const topSafePage = Math.min(topPage, topPages)
  const topSlice = topRows.slice((topSafePage - 1) * PAGE_SIZE, topSafePage * PAGE_SIZE)

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-slate-800">
          <BarChart3 size={15} className="text-brand-600" />
          Аналитика сайта
        </h3>
        <div className="flex items-center gap-1 overflow-x-auto">
          {ANALYTICS_PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPeriod(item.key)}
              className={cn(
                'shrink-0 rounded-lg px-2 py-1 text-[13.5px] font-semibold transition',
                period === item.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !data && <div className="skeleton mt-3 h-24 rounded-xl" />}

      {error && !loading && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[14px] text-rose-700">{error}</p>
      )}

      {totals && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <BigStat label="Просмотры сайта" value={totals.site_views} icon={<Eye size={16} />} tone="bg-brand-50 text-brand-600" />
            <BigStat label="Просмотры объявлений" value={totals.listing_views} icon={<TrendingUp size={16} />} tone="bg-indigo-50 text-indigo-600" />
            <BigStat label="Клики по контактам" value={totals.contact_clicks} icon={<MousePointerClick size={16} />} tone="bg-emerald-50 text-emerald-600" />
            <BigStat label="Посетители" value={totals.visitors} icon={<Users size={16} />} tone="bg-amber-50 text-amber-600" />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-500">
            <span>Новых объявлений: <b className="text-slate-800">{data?.new_listings ?? 0}</b></span>
            <span>Новых пользователей: <b className="text-slate-800">{data?.new_users ?? 0}</b></span>
            <span className="flex items-center gap-1"><CalendarRange size={11} /> {ANALYTICS_PERIODS.find((item) => item.key === period)?.label}</span>
          </div>

          {series.length === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-3 text-[14px] text-slate-500">
              За выбранный период событий ещё нет. Статистика начнёт собираться с момента публикации обновления.
            </p>
          ) : (
            <>
              <div className="mt-4 flex h-32 items-end gap-1 overflow-x-auto">
                {series.map((point) => (
                  <div key={point.bucket} className="flex min-w-[10px] flex-1 flex-col items-center justify-end gap-1">
                    <div className="flex h-24 w-full items-end justify-center gap-0.5">
                      <span
                        className="w-1/2 rounded-t bg-brand-500/80"
                        style={{ height: `${Math.max(2, (point.site_views / peak) * 100)}%` }}
                        title={`${bucketLabel(point.bucket, bucket)}: ${point.site_views} просмотров сайта`}
                      />
                      <span
                        className="w-1/2 rounded-t bg-indigo-400/80"
                        style={{ height: `${Math.max(2, (point.listing_views / peak) * 100)}%` }}
                        title={`${bucketLabel(point.bucket, bucket)}: ${point.listing_views} просмотров объявлений`}
                      />
                    </div>
                    <span className="whitespace-nowrap text-[11px] text-slate-400">{bucketLabel(point.bucket, bucket)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-3 text-[12.5px] text-slate-500">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-brand-500/80" /> просмотры сайта</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-indigo-400/80" /> просмотры объявлений</span>
              </div>
            </>
          )}

          {(data?.top_listings.length ?? 0) > 0 && (
            <div className="mt-4">
              <p className="text-[14px] font-bold text-slate-700">Топ объявлений</p>
              <div className="mt-1.5 divide-y divide-slate-50">
                {topSlice.map((row) => (
                  <div key={`${row.kind}-${row.id}`} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-slate-800">{row.title || 'Без названия'}</p>
                      <p className="truncate text-[12.5px] text-slate-400">
                        {TAB_LABELS[row.kind === 'apartment' ? 'home' : row.kind === 'deal' ? 'deals' : 'services']} · {row.city || '-'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[12.5px] font-semibold text-slate-600">
                      <Eye size={10} className="mr-0.5 inline" />
                      {row.views}
                    </span>
                    <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[12.5px] font-semibold text-emerald-700">
                      <MousePointerClick size={10} className="mr-0.5 inline" />
                      {row.clicks}
                    </span>
                  </div>
                ))}
              </div>
              <Pager page={topSafePage} total={topPages} onChange={setTopPage} />
            </div>
          )}

          {(data?.by_city.length ?? 0) > 0 && (
            <div className="mt-4">
              <p className="text-[14px] font-bold text-slate-700">Просмотры по городам</p>
              <div className="mt-1.5 space-y-1.5">
                {data?.by_city.slice(0, 8).map((row) => {
                  const maxCityViews = Math.max(1, ...(data?.by_city ?? []).map((entry) => entry.views))
                  return (
                    <div key={row.city} className="flex items-center gap-2">
                      <span className="w-24 shrink-0 truncate text-[13px] text-slate-600">{row.city}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className="block h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500"
                          style={{ width: `${(row.views / maxCityViews) * 100}%` }}
                        />
                      </span>
                      <span className="w-8 shrink-0 text-right text-[12.5px] font-semibold text-slate-500">{row.views}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}



// ---------------------------------------------------------------------------
// Футер и контакты
// ---------------------------------------------------------------------------
