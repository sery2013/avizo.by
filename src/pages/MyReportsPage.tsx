import { ArrowLeft, ChevronRight, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { fetchMyReports, REPORT_REASONS, REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from '../lib/reports'
import type { Report } from '../lib/types'
import { cn, formatDateShort } from '../lib/utils'

const KIND_LABEL: Record<string, string> = { apartment: 'квартира', service: 'услуга', deal: 'акция' }

export function MyReportsPage() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    fetchMyReports()
      .then(setReports)
      .catch(() => setReports([]))
      .finally(() => setLoading(false))
  }, [authLoading, user])

  if (!authLoading && !user) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[19px] font-extrabold text-slate-900">Войдите, чтобы видеть свои обращения</p>
        <Link to="/profile" className="btn-primary mx-auto mt-5 inline-flex px-5">
          Перейти в профиль
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-10 pt-4 lg:px-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-500"
      >
        <ArrowLeft size={16} />
        Назад
      </button>

      <div className="card p-4">
        <p className="text-[16.5px] font-bold text-slate-900">Мои обращения</p>
        <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
          Здесь видно, что происходит с вашими жалобами. Можно ответить модератору и приложить скриншоты.
        </p>
      </div>

      {loading ? (
        <div className="mt-3 space-y-2.5">
          <div className="skeleton h-20 rounded-2xl" />
          <div className="skeleton h-20 rounded-2xl" />
        </div>
      ) : reports.length === 0 ? (
        <div className="card mt-3 p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
            <ShieldCheck size={22} />
          </div>
          <p className="mt-3 text-[16px] font-semibold text-slate-800">Обращений нет</p>
          <p className="mt-1 text-[14.5px] text-slate-500">Если увидите подозрительное объявление, нажмите «Пожаловаться».</p>
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {reports.map((report) => (
            <Link key={report.id} to={`/reports/${report.id}`} className="card flex items-center gap-3 p-4 transition hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[15px] font-bold text-slate-900">
                    {REPORT_REASONS[report.reason] ?? report.reason}
                  </p>
                  <span className={cn('chip shrink-0', REPORT_STATUS_TONE[report.status])}>
                    {REPORT_STATUS_LABEL[report.status]}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[13.5px] text-slate-500">
                  {report.item_title ?? 'Объявление удалено'} · {KIND_LABEL[report.item_type]} ·{' '}
                  {formatDateShort(report.created_at)}
                </p>
              </div>
              <ChevronRight size={18} className="shrink-0 text-slate-300" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
