import { ArrowLeft, CheckCircle2, ImagePlus, Loader2, Send, ShieldCheck, XCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { setListingActive } from '../lib/queries'
import {
  evidenceUrl,
  fetchReport,
  fetchReportMessages,
  REPORT_STATUS_LABEL,
  REPORT_STATUS_TONE,
  REPORT_REASONS,
  REPORTS_EVENT,
  sendReportMessage,
  setReportStatus,
} from '../lib/reports'
import type { Report, ReportMessage } from '../lib/types'
import { cn } from '../lib/utils'

const KIND_LABEL: Record<string, string> = { apartment: 'квартира', service: 'услуга', deal: 'акция' }
const KIND_PATH: Record<string, string> = { apartment: 'apartment', service: 'service', deal: 'deal' }

function timeLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')} ${String(
    date.getHours(),
  ).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function MessageBubble({ message }: { message: ReportMessage }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    if (message.image_path) {
      void evidenceUrl(message.image_path).then((url) => {
        if (active) setSrc(url)
      })
    }
    return () => {
      active = false
    }
  }, [message.image_path])

  return (
    <div className={cn('flex flex-col gap-1', message.by_admin ? 'items-start' : 'items-end')}>
      <div
        className={cn(
          'max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed',
          message.by_admin
            ? 'bg-slate-100 text-slate-800'
            : 'bg-brand-600 text-white',
        )}
      >
        {message.body && <p className="whitespace-pre-line">{message.body}</p>}
        {message.image_path &&
          (src ? (
            <a href={src} target="_blank" rel="noreferrer" className="mt-2 block">
              <img src={src} alt="Скриншот" className="max-h-56 rounded-xl object-cover" />
            </a>
          ) : (
            <div className="mt-2 h-24 w-40 animate-pulse rounded-xl bg-slate-200/70" />
          ))}
      </div>
      <span className="px-1 text-[11.5px] text-slate-400">
        {message.by_admin ? 'Модератор' : message.author_name ?? 'Пользователь'} · {timeLabel(message.created_at)}
      </span>
    </div>
  )
}

export function ReportCasePage() {
  const { id } = useParams<{ id: string }>()
  const { user, isAdmin, loading: authLoading } = useAuth()
  const { show } = useToast()
  const navigate = useNavigate()
  const [report, setReport] = useState<Report | null>(null)
  const [itemTitle, setItemTitle] = useState<string | null>(null)
  const [messages, setMessages] = useState<ReportMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!id) return
    try {
      const [{ report: nextReport, itemTitle: title }, nextMessages] = await Promise.all([
        fetchReport(id),
        fetchReportMessages(id),
      ])
      setReport(nextReport)
      setItemTitle(title)
      setMessages(nextMessages)
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось открыть обращение', 'error')
    } finally {
      setLoading(false)
    }
  }, [id, show])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setLoading(false)
      return
    }
    void load()
  }, [authLoading, user, load])

  useEffect(() => {
    const onEvent = () => void load()
    window.addEventListener(REPORTS_EVENT, onEvent)
    return () => window.removeEventListener(REPORTS_EVENT, onEvent)
  }, [load])

  const send = async () => {
    if (!id || (!text.trim() && !file)) return
    setSending(true)
    try {
      await sendReportMessage({ reportId: id, body: text, file, isAdmin })
      setText('')
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось отправить сообщение', 'error')
    } finally {
      setSending(false)
    }
  }

  const requestEvidence = async () => {
    if (!report) return
    setBusy('evidence')
    try {
      await setReportStatus(report.id, 'in_progress', 'Запрошены доказательства у заявителя')
      await sendReportMessage({
        reportId: report.id,
        body:
          'Здравствуйте! Чтобы разобраться, пришлите, пожалуйста, скриншоты переписки, чеки об оплате или другие доказательства. Ответьте в этом обращении.',
        isAdmin: true,
      })
      show('Запрос отправлен, пользователь получит уведомление', 'success')
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось отправить запрос', 'error')
    } finally {
      setBusy(null)
    }
  }

  const decide = async (action: 'hide' | 'reject') => {
    if (!report) return
    setBusy(action)
    try {
      if (action === 'hide') {
        await setListingActive(report.item_type as 'apartment' | 'service' | 'deal', report.item_id, false)
        await setReportStatus(report.id, 'resolved', 'Объявление скрыто модератором')
        await sendReportMessage({
          reportId: report.id,
          body: 'Жалоба подтверждена, объявление скрыто. Спасибо, что сообщили.',
          isAdmin: true,
        })
        show('Объявление скрыто', 'success')
      } else {
        await setReportStatus(report.id, 'rejected', 'Нарушение не подтверждено')
        await sendReportMessage({
          reportId: report.id,
          body: 'Жалоба отклонена: нарушение не подтверждено. Спасибо за обращение.',
          isAdmin: true,
        })
        show('Жалоба отклонена', 'success')
      }
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось выполнить действие', 'error')
    } finally {
      setBusy(null)
    }
  }

  if (authLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 pt-4">
        <div className="skeleton h-12 rounded-2xl" />
        <div className="skeleton mt-3 h-64 rounded-2xl" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[19px] font-extrabold text-slate-900">Войдите, чтобы открыть обращение</p>
        <Link to="/profile" className="btn-primary mx-auto mt-5 inline-flex px-5">
          Перейти в профиль
        </Link>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[19px] font-extrabold text-slate-900">Обращение не найдено</p>
        <button type="button" onClick={() => navigate(-1)} className="btn-soft mx-auto mt-5 inline-flex px-5">
          Назад
        </button>
      </div>
    )
  }

  const listingLink = `/listing/${KIND_PATH[report.item_type]}/${report.item_id}`

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-28 pt-4 lg:px-6">
      <button type="button" onClick={() => navigate(-1)} className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-500">
        <ArrowLeft size={16} />
        Назад
      </button>

      <section className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[16.5px] font-bold text-slate-900">
              {REPORT_REASONS[report.reason] ?? report.reason}
            </p>
            <Link to={listingLink} className="mt-0.5 block truncate text-[14px] text-brand-700 hover:underline">
              {itemTitle ?? 'Объявление удалено'} · {KIND_LABEL[report.item_type]}
            </Link>
          </div>
          <span className={cn('chip shrink-0', REPORT_STATUS_TONE[report.status])}>
            {REPORT_STATUS_LABEL[report.status]}
          </span>
        </div>
        {report.comment && (
          <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-[14.5px] leading-relaxed text-slate-600">
            {report.comment}
          </p>
        )}
        <p className="mt-2 text-[13px] text-slate-400">
          Обращение от {timeLabel(report.created_at)} · номер {report.id.slice(0, 8)}
        </p>

        {isAdmin && report.status !== 'resolved' && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => void requestEvidence()}
              disabled={busy !== null}
              className="btn-soft inline-flex items-center gap-1.5 px-3 py-2 text-[14px]"
            >
              {busy === 'evidence' ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
              Запросить доказательства
            </button>
            <button
              type="button"
              onClick={() => void decide('hide')}
              disabled={busy !== null}
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-2 text-[14px]"
            >
              {busy === 'hide' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Подтвердить и скрыть
            </button>
            <button
              type="button"
              onClick={() => void decide('reject')}
              disabled={busy !== null}
              className="btn-soft inline-flex items-center gap-1.5 px-3 py-2 text-[14px]"
            >
              {busy === 'reject' ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
              Отклонить
            </button>
          </div>
        )}
      </section>

      <section className="card mt-3 flex flex-col gap-3 p-4">
        <p className="text-[14.5px] font-bold text-slate-900">Переписка по обращению</p>
        {messages.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-3 py-3 text-[14px] leading-relaxed text-slate-500">
            {isAdmin
              ? 'Сообщений пока нет. Напишите заявителю или запросите доказательства.'
              : 'Модератор скоро ответит. Можно сразу приложить скриншоты переписки или оплаты.'}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </div>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur lg:static lg:mt-3 lg:rounded-2xl lg:border lg:border-slate-200 lg:px-3.5">
        <div className="mx-auto flex w-full max-w-[760px] items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Прикрепить скриншот"
            className={cn(
              'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition active:scale-95',
              file && 'bg-emerald-50 text-emerald-600',
            )}
          >
            <ImagePlus size={18} />
          </button>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={1}
            placeholder={file ? 'Файл прикреплён, добавьте текст' : 'Сообщение по обращению'}
            className="max-h-28 min-h-10 flex-1 resize-none rounded-2xl bg-slate-100 px-3 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || (!text.trim() && !file)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white transition active:scale-95 disabled:opacity-40"
            aria-label="Отправить"
          >
            {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
          </button>
        </div>
        {file && <p className="mx-auto mt-1 w-full max-w-[760px] truncate text-[12px] text-slate-500">{file.name}</p>}
      </div>
    </div>
  )
}
