import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Copy,
  Forward,
  RotateCcw,
  ImagePlus,
  Link2,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { copyText } from '../lib/clipboard'
import { setListingActive } from '../lib/queries'
import {
  evidenceUrl,
  fetchReportCase,
  fetchReportMessages,
  fetchReportStats,
  fetchReportTemplates,
  REPORT_REASONS,
  REPORT_STATUS_LABEL,
  REPORT_STATUS_TONE,
  REPORTS_EVENT,
  sendReportMessage,
  setReportStatus,
  unblockUser,
  uploadEvidence,
} from '../lib/reports'
import type { ReportAudience, ReportCase, ReportMessage, ReportSubjectStats, ReportTemplate } from '../lib/types'
import { cn, formatDateShort } from '../lib/utils'

const KIND_LABEL: Record<string, string> = { apartment: 'квартира', service: 'услуга', deal: 'акция' }
const KIND_PATH: Record<string, string> = { apartment: 'apartment', service: 'service', deal: 'deal' }

function timeLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')} ${String(
    date.getHours(),
  ).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function MessageBubble({
  message,
  showAudience,
  onForward,
}: {
  message: ReportMessage
  showAudience: boolean
  onForward?: (message: ReportMessage) => void
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [linkBroken, setLinkBroken] = useState(false)
  useEffect(() => {
    let active = true
    if (message.image_path) {
      void evidenceUrl(message.image_path).then((url) => {
        if (!active) return
        setSrc(url)
        setFailed(!url)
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
          message.by_admin ? 'bg-slate-100 text-slate-800' : 'bg-brand-600 text-white',
        )}
      >
        {message.body && <p className="whitespace-pre-line">{message.body}</p>}
        {message.image_url &&
          (linkBroken ? (
            <p className="mt-2 rounded-lg bg-white/60 px-2 py-1.5 text-[12.5px] text-slate-500">Картинка не открылась</p>
          ) : (
            <a
              href={message.image_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 block"
            >
              <img
                src={message.image_url}
                alt="Картинка по ссылке"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setLinkBroken(true)}
                className="max-h-56 rounded-xl object-cover"
              />
            </a>
          ))}
        {message.image_path &&
          (src ? (
            <a href={src} target="_blank" rel="noreferrer" className="mt-2 block">
              <img src={src} alt="Скриншот" className="max-h-56 rounded-xl object-cover" />
            </a>
          ) : failed ? (
            <p className="mt-2 rounded-lg bg-white/60 px-2 py-1.5 text-[12.5px] text-slate-500">
              Скриншот недоступен
            </p>
          ) : (
            <div className="mt-2 h-24 w-40 animate-pulse rounded-xl bg-slate-200/70" />
          ))}
      </div>
      <span className="flex items-center gap-1.5 px-1 text-[11.5px] text-slate-400">
        <span>
          {message.by_admin ? 'Модератор' : message.author_name ?? 'Пользователь'} · {timeLabel(message.created_at)}
          {showAudience && message.audience === 'owner' && ' · автору объявления'}
        </span>
        {onForward && message.body && (
          <button
            type="button"
            onClick={() => onForward(message)}
            title={message.audience === 'all' ? 'Переслать автору объявления' : 'Переслать заявителю'}
            className="inline-flex items-center gap-0.5 rounded-full px-1 py-0.5 font-semibold text-slate-400 transition hover:bg-slate-100 hover:text-brand-700"
          >
            <Forward size={11} />
            {message.audience === 'all' ? 'автору' : 'заявителю'}
          </button>
        )}
      </span>
    </div>
  )
}

function UserCard({
  title,
  name,
  created,
  verified,
  total,
  confirmed,
  rejected,
  blocked,
}: {
  title: string
  name: string | null
  created: string
  verified: boolean
  total: number
  confirmed: number
  rejected?: number
  blocked?: string | null
}) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <p className="mt-0.5 truncate text-[14.5px] font-bold text-slate-900">{name ?? 'пользователь'}</p>
      <p className="mt-0.5 text-[13px] text-slate-500">
        с {formatDateShort(created)} · телефон {verified ? 'подтверждён' : 'не подтверждён'}
      </p>
      <p className="mt-1 text-[13px] text-slate-600">
        жалоб: <span className="font-semibold text-slate-900">{total}</span> · подтверждено{' '}
        <span className="font-semibold text-emerald-600">{confirmed}</span>
        {rejected !== undefined && (
          <>
            {' '}
            · отклонено <span className="font-semibold text-slate-500">{rejected}</span>
          </>
        )}
      </p>
      {blocked && (
        <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[12px] font-semibold text-rose-600">
          <ShieldAlert size={12} /> заблокирован
        </p>
      )}
    </div>
  )
}

export function ReportCasePage() {
  const { id } = useParams<{ id: string }>()
  const { user, loading: authLoading } = useAuth()
  const { show } = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState<ReportCase | null>(null)
  const [messages, setMessages] = useState<ReportMessage[]>([])
  const [stats, setStats] = useState<ReportSubjectStats | null>(null)
  const [templates, setTemplates] = useState<ReportTemplate[]>([])
  const [audience, setAudience] = useState<ReportAudience | 'both'>('all')
  const [imageLink, setImageLink] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!id) return
    try {
      const [caseData, nextMessages] = await Promise.all([fetchReportCase(id), fetchReportMessages(id)])
      setData(caseData)
      setMessages(nextMessages)
      if (caseData.role === 'admin') {
        const [nextStats, nextTemplates] = await Promise.all([fetchReportStats(id), fetchReportTemplates()])
        setStats(nextStats)
        setTemplates(nextTemplates)
      }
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
    if (!id || !data || (!text.trim() && !file && !imageLink.trim())) return
    const link = imageLink.trim()
    if (link && !/^https?:\/\//i.test(link)) {
      show('Ссылка должна начинаться с http:// или https://', 'error')
      return
    }
    setSending(true)
    try {
      const admin = data.role === 'admin'
      const targets: ReportAudience[] = !admin
        ? [data.role === 'owner' ? 'owner' : 'all']
        : audience === 'both'
          ? ['all', 'owner']
          : [audience]
      const imagePath = file && user ? await uploadEvidence(file, user.id) : null
      for (const target of targets) {
        await sendReportMessage({
          reportId: id,
          body: text,
          imagePath,
          imageUrl: link || null,
          isAdmin: admin,
          audience: target,
        })
      }
      setText('')
      setFile(null)
      setImageLink('')
      setLinkOpen(false)
      if (fileRef.current) fileRef.current.value = ''
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось отправить сообщение', 'error')
    } finally {
      setSending(false)
    }
  }

  const forward = async (message: ReportMessage) => {
    if (!data || data.role !== 'admin' || !message.body) return
    const target: ReportAudience = message.audience === 'all' ? 'owner' : 'all'
    const source = message.audience === 'all' ? 'заявителя' : 'автора объявления'
    try {
      await sendReportMessage({
        reportId: data.id,
        body: `Переслано от ${source}: ${message.body}`,
        imageUrl: message.image_url ?? null,
        isAdmin: true,
        audience: target,
      })
      show(target === 'owner' ? 'Переслано автору объявления' : 'Переслано заявителю', 'success')
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось переслать', 'error')
    }
  }

  const copyTemplate = async (body: string) => {
    const ok = await copyText(body)
    show(ok ? 'Шаблон скопирован' : 'Не удалось скопировать', ok ? 'success' : 'error')
  }

  const requestEvidence = async () => {
    if (!data) return
    setBusy('evidence')
    try {
      await setReportStatus(data.id, 'in_progress', 'Запрошены доказательства у заявителя')
      await sendReportMessage({
        reportId: data.id,
        body: 'Здравствуйте! Чтобы разобраться, пришлите, пожалуйста, скриншоты переписки, чеки об оплате или другие доказательства. Ответьте в этом обращении.',
        isAdmin: true,
        audience: 'all',
      })
      show('Запрос отправлен, заявитель получил уведомление', 'success')
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось отправить запрос', 'error')
    } finally {
      setBusy(null)
    }
  }

  const decide = async (action: 'hide' | 'reject') => {
    if (!data) return
    if (data.status === 'resolved' || data.status === 'rejected') return
    setBusy(action)
    try {
      if (action === 'hide') {
        await setListingActive(data.item_type, data.item_id, false)
        await setReportStatus(data.id, 'resolved', 'Объявление скрыто модератором')
        await sendReportMessage({
          reportId: data.id,
          body: 'Жалоба подтверждена, объявление скрыто. Спасибо, что сообщили.',
          isAdmin: true,
          audience: 'all',
        })
        if (data.owner_id) {
          await sendReportMessage({
            reportId: data.id,
            body: 'Объявление скрыто по жалобе. Если это ошибка, напишите возражение в этом обращении и приложите доказательства.',
            isAdmin: true,
            audience: 'owner',
          }).catch(() => undefined)
        }
        show('Объявление скрыто, автор получил уведомление', 'success')
      } else {
        await setReportStatus(data.id, 'rejected', 'Нарушение не подтверждено')
        await sendReportMessage({
          reportId: data.id,
          body: 'Жалоба отклонена: нарушение не подтверждено. Спасибо за обращение.',
          isAdmin: true,
          audience: 'all',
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

  const reopen = async () => {
    if (!data) return
    setBusy('reopen')
    try {
      await setReportStatus(data.id, 'new', 'Обращение возвращено в работу')
      await sendReportMessage({
        reportId: data.id,
        body: 'Обращение возвращено в работу. Продолжаем разбор.',
        isAdmin: true,
        audience: 'all',
      }).catch(() => undefined)
      show('Обращение возвращено в работу', 'success')
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось вернуть в работу', 'error')
    } finally {
      setBusy(null)
    }
  }

  const unblock = async () => {
    if (!stats?.owner) return
    setBusy('unblock')
    try {
      await unblockUser(stats.owner.id)
      await sendReportMessage({
        reportId: data?.id ?? '',
        body: 'Аккаунт разблокирован. Объявления можно включить заново в профиле.',
        isAdmin: true,
        audience: 'owner',
      }).catch(() => undefined)
      show('Аккаунт разблокирован', 'success')
      await load()
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не удалось разблокировать', 'error')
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

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[19px] font-extrabold text-slate-900">Обращение не найдено</p>
        <button type="button" onClick={() => navigate(-1)} className="btn-soft mx-auto mt-5 inline-flex px-5">
          Назад
        </button>
      </div>
    )
  }

  const isOwner = data.role === 'owner'
  const isAdminView = data.role === 'admin'
  const final = data.status === 'resolved' || data.status === 'rejected'
  const listingLink = `/listing/${KIND_PATH[data.item_type]}/${data.item_id}/`

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-28 pt-4 lg:px-6">
      {data.role === 'admin' ? (
        <div className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-slate-500">
          <Link to="/admin?tab=reports" className="text-brand-700 hover:underline">
            Жалобы
          </Link>
          <ChevronRight size={13} className="text-slate-300" />
          <span>Обращение {data.id.slice(0, 8)}</span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-slate-500"
        >
          <ArrowLeft size={16} />
          Назад
        </button>
      )}

      <section className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[16.5px] font-bold text-slate-900">
              {isOwner
                ? `Жалоба на ваше объявление: ${REPORT_REASONS[data.reason] ?? data.reason}`
                : REPORT_REASONS[data.reason] ?? data.reason}
            </p>
            <Link to={listingLink} className="mt-0.5 block truncate text-[14px] text-brand-700 hover:underline">
              {data.item_title ?? 'Объявление удалено'} · {KIND_LABEL[data.item_type]}
            </Link>
          </div>
          <span className={cn('chip shrink-0', REPORT_STATUS_TONE[data.status])}>
            {REPORT_STATUS_LABEL[data.status]}
          </span>
        </div>

        {data.comment && (
          <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-[14.5px] leading-relaxed text-slate-600">
            {data.comment}
          </p>
        )}

        {final && !isAdminView && (
          <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-[14px] leading-relaxed text-slate-600">
            Обращение закрыто. Если появились новые доказательства или вопрос не решён, напишите здесь -
            модератор увидит сообщение и вернёт обращение в работу.
          </p>
        )}

        {isOwner && (
          <p className="mt-2.5 rounded-xl bg-amber-50 px-3 py-2.5 text-[14px] leading-relaxed text-amber-800">
            Объявление скрыто до проверки. Если это ошибка, напишите возражение и приложите доказательства:
            скриншоты переписки, договор, чек. Модератор увидит ответ здесь же.
          </p>
        )}

        <p className="mt-2 text-[13px] text-slate-400">
          Обращение от {timeLabel(data.created_at)} · номер {data.id.slice(0, 8)}
        </p>

        {isAdminView && stats && (stats.owner || stats.reporter) && (
          <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2">
            {stats.owner && (
              <UserCard
                title="Автор объявления"
                name={stats.owner.name}
                created={stats.owner.created_at}
                verified={stats.owner.phone_verified}
                total={stats.against}
                confirmed={stats.confirmed}
                rejected={stats.rejected}
                blocked={stats.owner.blocked_at ?? null}
              />
            )}
            {stats.reporter && (
              <UserCard
                title="Заявитель"
                name={stats.reporter.name}
                created={stats.reporter.created_at}
                verified={stats.reporter.phone_verified}
                total={stats.reporter_total}
                confirmed={stats.reporter_confirmed}
              />
            )}
          </div>
        )}

        {isAdminView && stats?.owner?.blocked_at && (
          <button
            type="button"
            onClick={() => void unblock()}
            disabled={busy !== null}
            className="btn-soft mt-2 inline-flex items-center gap-1.5 px-3 py-2 text-[14px]"
          >
            {busy === 'unblock' ? <Loader2 size={14} className="animate-spin" /> : <Unlock size={14} />}
            Разблокировать аккаунт
          </button>
        )}

        {isAdminView && final && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => void reopen()}
              disabled={busy !== null}
              className="btn-soft inline-flex items-center gap-1.5 px-3 py-2 text-[14px]"
            >
              {busy === 'reopen' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              Вернуть в работу
            </button>
            <span className="text-[12.5px] text-slate-400">
              Пользователь может дописать - обращение вернётся в работу само
            </span>
          </div>
        )}

        {isAdminView && !final && (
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
        {isAdminView && data?.owner_id && data.role === 'admin' ? (
          <div className="flex flex-col gap-3">
            {([
              { key: 'all' as ReportAudience, title: 'Заявитель', list: messages.filter((m) => m.audience === 'all') },
              { key: 'owner' as ReportAudience, title: 'Автор объявления', list: messages.filter((m) => m.audience === 'owner') },
            ]).map((thread) => (
              <div key={thread.key} className="rounded-xl bg-slate-50/80 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-bold uppercase tracking-wide text-slate-500">
                    {thread.title} · {thread.list.length}
                  </p>
                  <button
                    type="button"
                    onClick={() => setAudience(thread.key)}
                    className="text-[12.5px] font-semibold text-brand-700"
                  >
                    Ответить
                  </button>
                </div>
                {thread.list.length === 0 ? (
                  <p className="mt-2 text-[13.5px] text-slate-400">Пока пусто</p>
                ) : (
                  <div className="mt-2 flex flex-col gap-3">
                    {thread.list.map((message) => (
                      <MessageBubble
                        key={message.id}
                        message={message}
                        showAudience={false}
                        onForward={(item) => void forward(item)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-3 py-3 text-[14px] leading-relaxed text-slate-500">
            {isAdminView
              ? 'Сообщений пока нет. Напишите заявителю или запросите доказательства.'
              : isOwner
                ? 'Напишите возражение и приложите доказательства. Это увидит только модератор.'
                : 'Модератор скоро ответит. Можно сразу приложить скриншоты переписки или оплаты.'}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} showAudience={isAdminView} />
            ))}
          </div>
        )}
      </section>

      {isAdminView && templates.length > 0 && (
        <section className="card mt-3 p-4">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-slate-400">
            <Sparkles size={13} /> Шаблоны ответов
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {templates.map((template) => (
              <span
                key={template.id}
                className="inline-flex items-stretch overflow-hidden rounded-full bg-slate-100 text-[13px] font-semibold text-slate-600"
              >
                <button
                  type="button"
                  onClick={() => setText(template.body)}
                  className="px-3 py-1.5 transition hover:bg-slate-200"
                  title="Подставить текст в поле ответа"
                >
                  {template.title}
                </button>
                <button
                  type="button"
                  onClick={() => void copyTemplate(template.body)}
                  aria-label={`Скопировать шаблон ${template.title}`}
                  title="Скопировать текст"
                  className="border-l border-white/60 px-2 py-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-slate-700"
                >
                  <Copy size={13} />
                </button>
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur lg:static lg:mt-3 lg:rounded-2xl lg:border lg:border-slate-200 lg:px-3.5">
        {isAdminView && data.owner_id && (
          <div className="mx-auto mb-2 flex w-full max-w-[760px] gap-1.5">
            {[
              { key: 'all' as const, label: 'Заявителю' },
              { key: 'owner' as const, label: 'Автору объявления' },
              { key: 'both' as const, label: 'Обеим' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setAudience(item.key)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[12.5px] font-semibold transition',
                  audience === item.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600',
                )}
              >
                {item.label}
              </button>
            ))}
            <span className="self-center text-[12px] text-slate-400">кому ответ</span>
          </div>
        )}
        {linkOpen && (
          <div className="mx-auto mb-2 flex w-full max-w-[760px] items-center gap-2">
            <input
              value={imageLink}
              onChange={(event) => setImageLink(event.target.value)}
              inputMode="url"
              placeholder="Ссылка на картинку, https://..."
              className="min-h-9 flex-1 rounded-xl bg-slate-100 px-3 py-2 text-[13.5px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
            {imageLink && (
              <button
                type="button"
                onClick={() => setImageLink('')}
                className="text-[12.5px] font-semibold text-slate-500"
              >
                Очистить
              </button>
            )}
          </div>
        )}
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
            onClick={() => setLinkOpen((prev) => !prev)}
            aria-label="Вставить ссылку на картинку"
            className={cn(
              'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition active:scale-95',
              imageLink && 'bg-emerald-50 text-emerald-600',
            )}
          >
            <Link2 size={17} />
          </button>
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
            placeholder={
              file ? 'Файл прикреплён, добавьте текст' : imageLink ? 'Ссылка добавлена, добавьте текст' : 'Сообщение по обращению'
            }
            className="max-h-28 min-h-10 flex-1 resize-none rounded-2xl bg-slate-100 px-3 py-2.5 text-[14.5px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-200"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending || (!text.trim() && !file && !imageLink.trim())}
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
