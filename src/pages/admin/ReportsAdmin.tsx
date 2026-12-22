import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Loader2, MessageSquare, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import type { Report, ReportStatus } from '../../lib/types'
import { StatsSkeleton } from '../../components/ui/Skeleton'
import { ReportTemplatesEditor } from '../../components/admin/ReportTemplatesEditor'
import { deleteReport, errorMessage, fetchReports, setListingActive } from '../../lib/queries'
import {
  REPORT_REASONS,
  REPORT_STATUS_LABEL,
  REPORT_STATUS_TONE,
  sendReportMessage,
  setReportStatus,
} from '../../lib/reports'
import { cn, formatDateShort } from '../../lib/utils'

type Filter = 'new' | 'in_progress' | 'decided' | 'all'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'new', label: 'Новые' },
  { key: 'in_progress', label: 'Ждут доказательств' },
  { key: 'decided', label: 'Решённые' },
  { key: 'all', label: 'Все' },
]

const KIND_LABEL: Record<string, string> = { apartment: 'квартира', service: 'услуга', deal: 'акция' }

export function ReportsAdmin() {
  const { show } = useToast()
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [filter, setFilter] = useState<Filter>('new')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchReports(filter)
      setReports(data)
      setSelected((prev) => new Set([...prev].filter((id) => data.some((report) => report.id === id))))
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [filter, show])

  useEffect(() => {
    void load()
  }, [load])

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allSelected = reports.length > 0 && reports.every((report) => selected.has(report.id))
  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(reports.map((report) => report.id)))
  }

  const requestEvidence = async (report: Report) => {
    setBusyId(report.id)
    try {
      await setReportStatus(report.id, 'in_progress', 'Запрошены доказательства у заявителя')
      await sendReportMessage({
        reportId: report.id,
        body:
          'Здравствуйте! Чтобы разобраться, пришлите, пожалуйста, скриншоты переписки, чеки об оплате или другие доказательства. Ответьте в этом обращении.',
        isAdmin: true,
      })
      show('Запрос отправлен, пользователь получил уведомление', 'success')
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const decide = async (report: Report, action: 'hide' | 'reject') => {
    setBusyId(report.id)
    try {
      if (action === 'hide') {
        await setReportStatus(report.id, 'resolved', 'Объявление скрыто модератором')
        await setListingActive(report.item_type, report.item_id, false).catch(() => undefined)
      } else {
        await setReportStatus(report.id, 'rejected', 'Нарушение не подтверждено')
      }
      show(action === 'hide' ? 'Объявление скрыто' : 'Жалоба отклонена', 'success')
      setReports((prev) => prev.filter((item) => item.id !== report.id))
      setSelected((prev) => {
        const next = new Set(prev)
        next.delete(report.id)
        return next
      })
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const removeReports = async (items: Report[]) => {
    if (!items.length) return
    const open = items.filter((item) => item.status !== 'resolved' && item.status !== 'rejected')
    if (open.length) {
      show('Удалять можно только решённые жалобы. Сначала подтвердите или отклоните их.', 'error')
      return
    }
    if (!window.confirm(`Удалить жалоб: ${items.length}? Восстановить не получится.`)) return
    setBulkBusy(true)
    try {
      for (const item of items) await deleteReport(item.id)
      const ids = new Set(items.map((item) => item.id))
      setReports((prev) => prev.filter((item) => !ids.has(item.id)))
      setSelected(new Set())
      show(`Удалено жалоб: ${items.length}`, 'success')
    } catch (error) {
      show(errorMessage(error) || 'Не удалось удалить жалобы', 'error')
    } finally {
      setBulkBusy(false)
    }
  }

  const bulk = async (action: 'hide' | 'reject') => {
    const items = reports.filter((report) => selected.has(report.id))
    if (!items.length) return
    setBulkBusy(true)
    try {
      for (const report of items) {
        if (action === 'hide') {
          await setReportStatus(report.id, 'resolved', 'Объявление скрыто модератором')
          await setListingActive(report.item_type, report.item_id, false).catch(() => undefined)
        } else {
          await setReportStatus(report.id, 'rejected', 'Нарушение не подтверждено')
        }
      }
      show(action === 'hide' ? `Скрыто объявлений: ${items.length}` : `Отклонено жалоб: ${items.length}`, 'success')
      const ids = new Set(items.map((item) => item.id))
      setReports((prev) => prev.filter((item) => !ids.has(item.id)))
      setSelected(new Set())
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBulkBusy(false)
    }
  }

  const countBy = (status: ReportStatus) => reports.filter((report) => report.status === status).length

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[16px] font-bold text-slate-900">Жалобы пользователей</p>
        <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
          Жалоба - это обращение с перепиской: можно ответить человеку, запросить скриншоты и принять решение.
          Объявление скрывается само, когда сумма весов жалоб доходит до 3: аккаунт старше недели или с
          подтверждённым телефоном весит 1, от суток до недели - 0,5, свежий - 0. Через сутки без решения
          объявление возвращается.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={cn(
                'rounded-full px-3 py-1.5 text-[13.5px] font-semibold transition',
                filter === item.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {selected.size > 0 &&
        (() => {
          const picked = reports.filter((report) => selected.has(report.id))
          const allDecided = picked.every(
            (report) => report.status === 'resolved' || report.status === 'rejected',
          )
          return (
            <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl bg-white px-3 py-2 text-slate-900 shadow-lg ring-1 ring-slate-900/10">
              <span className="text-[13.5px] font-semibold">Выбрано: {selected.size}</span>
              {!allDecided && (
                <>
                  <button
                    type="button"
                    onClick={() => void bulk('hide')}
                    disabled={bulkBusy}
                    className="btn-primary ml-auto px-3 py-1.5 text-[13px]"
                  >
                    Скрыть объявления
                  </button>
                  <button
                    type="button"
                    onClick={() => void bulk('reject')}
                    disabled={bulkBusy}
                    className="btn-soft px-3 py-1.5 text-[13px]"
                  >
                    Отклонить
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => void removeReports(picked)}
                disabled={bulkBusy}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 text-[13px] font-semibold text-rose-600 transition disabled:opacity-50',
                  allDecided && 'ml-auto',
                )}
              >
                {bulkBusy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                Удалить
              </button>
            </div>
          )
        })()}

      {loading ? (
        <StatsSkeleton />
      ) : reports.length === 0 ? (
        <div className="card p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
            <ShieldCheck size={22} />
          </div>
          <p className="mt-3 text-[16px] font-semibold text-slate-800">Жалоб нет</p>
          <p className="mt-1 text-[14.5px] text-slate-500">
            {filter === 'new' ? 'Новых обращений нет, загляните в «Все».' : 'Здесь появятся обращения пользователей.'}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 px-1">
            <button
              type="button"
              onClick={toggleAll}
              className="text-[13px] font-semibold text-slate-500 hover:text-slate-800"
            >
              {allSelected ? 'Снять выбор' : 'Выбрать все'}
            </button>
            <span className="text-[12.5px] text-slate-400">
              {countBy('new')} новых · {countBy('in_progress')} ждут доказательств
            </span>
            {filter === 'decided' && reports.length > 0 && (
              <button
                type="button"
                onClick={() => void removeReports(reports)}
                disabled={bulkBusy}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-rose-600 disabled:opacity-50"
              >
                <Trash2 size={12} />
                Удалить все решённые
              </button>
            )}
            <button
              type="button"
              onClick={() => void load()}
              className="ml-auto inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-700"
            >
              <RefreshCw size={12} />
              Обновить
            </button>
          </div>

          <div className="space-y-2.5">
            {reports.map((report) => {
              const awaiting = report.replies ? !report.last_reply_by_admin : false
              return (
                <div key={report.id} className="card p-4">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={selected.has(report.id)}
                      onChange={() => toggle(report.id)}
                      aria-label="Выбрать жалобу"
                      className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[15.5px] font-bold text-slate-900">
                            {REPORT_REASONS[report.reason] ?? report.reason}
                          </p>
                          <Link
                            to={`/reports/${report.id}`}
                            className="mt-0.5 block truncate text-[14.5px] text-brand-700 hover:underline"
                          >
                            {report.item_title ?? 'Объявление удалено'} · {KIND_LABEL[report.item_type]}
                          </Link>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className={cn('chip', REPORT_STATUS_TONE[report.status])}>
                            {REPORT_STATUS_LABEL[report.status]}
                          </span>
                          <span className="chip bg-slate-100 text-slate-500" title="Вес жалобы">
                            вес {report.weight ?? 1}
                          </span>
                        </div>
                      </div>

                      {report.comment && (
                        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[14.5px] leading-relaxed text-slate-600">
                          {report.comment}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-400">
                        <span>Отправил: {report.reporter_name ?? 'пользователь'}</span>
                        <span>·</span>
                        <span>{formatDateShort(report.created_at)}</span>
                        {report.replies ? (
                          <>
                            <span>·</span>
                            <span
                              className={cn(
                                'inline-flex items-center gap-1',
                                awaiting && 'font-semibold text-amber-600',
                              )}
                            >
                              <MessageSquare size={12} />
                              {awaiting ? 'есть ответ пользователя' : 'переписка'}
                            </span>
                          </>
                        ) : null}
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <Link
                          to={`/reports/${report.id}`}
                          className="btn-soft inline-flex items-center gap-1 px-3 py-2 text-[14px]"
                        >
                          Открыть обращение
                          <ChevronRight size={14} />
                        </Link>
                        {report.status !== 'resolved' && report.status !== 'rejected' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void requestEvidence(report)}
                              disabled={busyId === report.id}
                              className="btn-soft inline-flex items-center gap-1 px-3 py-2 text-[14px]"
                            >
                              {busyId === report.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <MessageSquare size={14} />
                              )}
                              Запросить доказательства
                            </button>
                            <button
                              type="button"
                              onClick={() => void decide(report, 'hide')}
                              disabled={busyId === report.id}
                              className="btn-primary px-3 py-2 text-[14px]"
                            >
                              Скрыть объявление
                            </button>
                            <button
                              type="button"
                              onClick={() => void decide(report, 'reject')}
                              disabled={busyId === report.id}
                              className="btn-soft px-3 py-2 text-[14px]"
                            >
                              Отклонить
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      <ReportTemplatesEditor />
    </div>
  )
}
