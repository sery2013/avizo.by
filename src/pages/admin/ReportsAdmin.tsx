import { useCallback, useEffect, useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import type { Report } from '../../lib/types'
import { StatsSkeleton } from '../../components/ui/Skeleton'
import { errorMessage, fetchReports, updateReport, setListingActive } from '../../lib/queries'
import { formatDateShort } from '../../lib/utils'
import { REPORT_REASONS } from './ModerationAdmin'


export function ReportsAdmin() {
  const { show } = useToast()
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [onlyNew, setOnlyNew] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchReports(onlyNew ? 'new' : 'all')
      setReports(data)
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [onlyNew, show])

  useEffect(() => {
    void load()
  }, [load])

  const decide = async (report: Report, action: 'hide' | 'reject') => {
    setBusyId(report.id)
    try {
      if (action === 'hide') {
        await setListingActive(report.item_type, report.item_id, false)
        await updateReport(report.id, { status: 'resolved', admin_note: 'Объявление скрыто' })
        show('Объявление скрыто', 'success')
      } else {
        await updateReport(report.id, { status: 'rejected' })
        show('Жалоба отклонена', 'success')
      }
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="card flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-[14px] font-bold text-slate-900">Жалобы пользователей</p>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            Жалобы не видны другим пользователям. Скрытие объявления убирает его из ленты, автор его не удаляет.
          </p>
        </div>
        <button type="button" onClick={() => setOnlyNew((value) => !value)} className="btn-soft shrink-0 px-3 py-2 text-[12px]">
          {onlyNew ? 'Только новые' : 'Все'}
        </button>
      </div>

      {loading ? (
        <StatsSkeleton />
      ) : reports.length === 0 ? (
        <div className="card p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
            <ShieldCheck size={22} />
          </div>
          <p className="mt-3 text-[14px] font-semibold text-slate-800">Жалоб нет</p>
          <p className="mt-1 text-[12.5px] text-slate-500">Здесь появятся обращения пользователей.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {reports.map((report) => (
            <div key={report.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-slate-900">
                    {REPORT_REASONS[report.reason] ?? report.reason}
                  </p>
                  <p className="mt-0.5 truncate text-[12.5px] text-slate-500">
                    {report.item_title ?? 'Объявление удалено'} · {report.item_type === 'apartment' ? 'квартира' : report.item_type === 'service' ? 'услуга' : 'акция'}
                  </p>
                </div>
                <span className="chip shrink-0 bg-slate-100 text-slate-500">{formatDateShort(report.created_at)}</span>
              </div>

              {report.comment && (
                <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] leading-relaxed text-slate-600">
                  {report.comment}
                </p>
              )}

              <p className="mt-2 text-[11.5px] text-slate-400">
                Отправил: {report.reporter_name ?? 'пользователь'}
                {report.status !== 'new' && ` · ${report.status === 'resolved' ? 'решено' : 'отклонено'}`}
              </p>

              {report.status === 'new' && (
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void decide(report, 'hide')}
                    disabled={busyId === report.id}
                    className="btn-primary flex-1 py-2 text-[12.5px]"
                  >
                    {busyId === report.id ? <Loader2 size={14} className="animate-spin" /> : 'Скрыть объявление'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void decide(report, 'reject')}
                    disabled={busyId === report.id}
                    className="btn-soft px-3 py-2 text-[12.5px]"
                  >
                    Отклонить
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
