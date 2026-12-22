import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, Loader2, Send } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { MESSAGE_EVENT } from '../hooks/MessageNotifications'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { MessagesDesktopShell } from '../components/messages/MessagesDesktopShell'
import {
  GUEST_PREFIX,
  fetchPeerInfo,
  fetchThread,
  isGuestPeer,
  markThreadRead,
  presenceLabel,
  sendMessage,
  type Message,
  type MessageKind,
} from '../lib/messages'
import { fetchRequests, setRequestStatus, type ListingRequest, type RequestStatus } from '../lib/requests'
import { RequestCard } from '../components/RequestCard'
import { VerifiedBadge } from '../components/VerifiedBadge'
import { cn, initials } from '../lib/utils'
import { listingPath } from '../lib/slug'

const KIND_PATH: Record<string, string> = {
  apartment: 'apartment',
  service: 'service',
  deal: 'deal',
}

function clock(value: string): string {
  const date = new Date(value)
  return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}

function dayLabel(value: string): string {
  const date = new Date(value)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86400000)
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  if (sameDay(date, today)) return 'Сегодня'
  if (sameDay(date, yesterday)) return 'Вчера'
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: 'long' })
}

export function MessageThreadPage() {
  const { kind: rawKind = '', listingId = '', peerId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const passedTitle = (location.state as { listingTitle?: string } | null)?.listingTitle
  const { user, loading } = useAuth()
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const kind = KIND_PATH[rawKind] as MessageKind | undefined
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [peer, setPeer] = useState<{ online: boolean; text: string }>({ online: false, text: '' })
  const [peerInfo, setPeerInfo] = useState<{ name: string | null; avatarUrl: string | null; verified: boolean }>({
    name: null,
    avatarUrl: null,
    verified: false,
  })
  const [requests, setRequests] = useState<Record<string, ListingRequest>>({})
  const streamRef = useRef<HTMLDivElement | null>(null)
  const composerRef = useRef<HTMLTextAreaElement | null>(null)
  const guest = isGuestPeer(peerId)

  const load = useCallback(async () => {
    if (!kind || !listingId || !peerId) return
    try {
      const list = await fetchThread(kind, listingId, peerId)
      setMessages(list)
      setError(null)
      await markThreadRead(kind, listingId, peerId)
      const requestIds = list.map((message) => message.request_id).filter((id): id is string => Boolean(id))
      if (requestIds.length) {
        const map = await fetchRequests(requestIds)
        setRequests(map)
        for (const request of Object.values(map)) {
          if (request.owner_id === user?.id && request.status === 'new') {
            void setRequestStatus(request.id, 'read').catch(() => {})
          }
        }
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить переписку')
      setMessages([])
    }
  }, [kind, listingId, peerId, user?.id])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!peerId) return
    let active = true
    const update = () =>
      fetchPeerInfo([peerId]).then((map) => {
        if (!active) return
        const info = map[peerId]
        setPeer(presenceLabel(info?.lastSeen))
        setPeerInfo({ name: info?.name ?? null, avatarUrl: info?.avatarUrl ?? null, verified: info?.verified ?? false })
      })
    void update()
    const timer = window.setInterval(update, 60_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [peerId])

  useEffect(() => {
    const handler = (event: Event) => {
      const message = (event as CustomEvent<Message>).detail
      if (!message || message.from_user !== peerId || message.listing_id !== listingId) return
      setMessages((current) => (current ? [...current, message] : [message]))
      if (kind) void markThreadRead(kind, listingId, peerId)
    }
    window.addEventListener(MESSAGE_EVENT, handler)
    return () => window.removeEventListener(MESSAGE_EVENT, handler)
  }, [kind, listingId, peerId])

  useEffect(() => {
    const stream = streamRef.current
    if (stream) stream.scrollTop = stream.scrollHeight
  }, [messages?.length])

  const title = messages?.[0]?.listing_title || passedTitle || 'Объявление'
  const peerName = useMemo(() => {
    if (peerInfo.name) return peerInfo.name
    if (guest) {
      const requestId = peerId.slice(GUEST_PREFIX.length)
      return requests[requestId]?.name || messages?.[0]?.from_name || 'Заявка без регистрации'
    }
    const incoming = messages?.find((message) => message.from_user === peerId && message.from_name)
    return incoming?.from_name || 'Пользователь'
  }, [messages, peerId, peerInfo.name, guest, requests])

  const submit = async () => {
    if (!kind || !user || !text.trim() || sending) return
    setSending(true)
    setError(null)
    try {
      const result = await sendMessage({
        kind,
        id: listingId,
        title,
        toUser: peerId,
        body: text,
      })
      if (result.error) {
        setError(result.error === 'auth' ? 'Нужно войти в аккаунт' : result.error)
        return
      }
      setText('')
      await load()
    } finally {
      setSending(false)
    }
  }

  const changeStatus = async (id: string, status: RequestStatus) => {
    setRequests((current) =>
      current[id] ? { ...current, [id]: { ...current[id], status } } : current,
    )
    try {
      await setRequestStatus(id, status)
    } catch {
      void load()
    }
  }

  if (!loading && !user) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[19px] font-extrabold text-slate-900">Войдите, чтобы продолжить переписку</p>
        <Link to="/profile" className="btn-primary mx-auto mt-5 inline-flex px-5">
          Перейти в профиль
        </Link>
      </div>
    )
  }

  const body = (
    <div className={cn('flex min-h-0 flex-col', isDesktop && 'h-full')}>
      <div className={cn('flex items-center gap-2', isDesktop && 'px-4 pt-3')}>
        {!isDesktop && (
          <button
            type="button"
            onClick={() => navigate('/profile/messages')}
            aria-label="Назад"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5"
          >
            <ArrowLeft size={18} />
          </button>
        )}
        <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">
          {peerInfo.avatarUrl ? (
            <img src={peerInfo.avatarUrl} alt={peerName} className="h-9 w-9 object-cover" />
          ) : (
            initials(peerName, null)
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5 text-[17px] font-extrabold leading-tight text-slate-900">
            <span className="min-w-0 truncate">{peerName}</span>
            {peerInfo.verified && (
              <span className="shrink-0">
                <VerifiedBadge />
              </span>
            )}
          </p>
          <p className="flex min-w-0 items-center gap-1 text-[13px] text-slate-400">
            <span
              className={cn(
                'inline-block h-1.5 w-1.5 shrink-0 rounded-full',
                guest ? 'bg-amber-400' : peer.online ? 'bg-emerald-500' : 'bg-slate-300',
              )}
            />
            <span className="min-w-0 truncate">{guest ? 'заявка с сайта' : peer.text || 'не в сети'}</span>
          </p>
        </div>
        {kind && (
          <Link
            to={listingPath(KIND_PATH[kind], listingId, passedTitle)}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[13.5px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-900/5"
          >
            <ExternalLink size={12} />
            <span className="hidden sm:inline">Объявление</span>
          </Link>
        )}
      </div>

      <div
        className={cn(
          'flex items-center gap-1.5 rounded-xl bg-brand-50/70 px-3 py-2 text-[13.5px] font-semibold text-brand-700',
          isDesktop ? 'mx-4 mt-2' : 'mt-2.5',
        )}
      >
        <span className="truncate">{title}</span>
      </div>

      <div
        ref={streamRef}
        className={cn(
          'space-y-1.5 overflow-y-auto pr-1',
          isDesktop ? 'mx-4 mt-3 min-h-0 flex-1' : 'mt-3 max-h-[calc(100dvh-330px)] min-h-[220px] flex-1',
        )}
      >
        {messages === null && (
          <div className="flex justify-center py-10 text-slate-300">
            <Loader2 size={20} className="animate-spin" />
          </div>
        )}

        {messages?.length === 0 && (
          <p className="rounded-xl bg-white px-3 py-4 text-center text-[14.5px] text-slate-500 ring-1 ring-slate-900/5">
            Переписки пока нет - напишите первым.
          </p>
        )}

        {messages?.map((message, index) => {
          const mine = message.from_user === user?.id
          const previous = messages[index - 1]
          const showDay = !previous || new Date(previous.created_at).toDateString() !== new Date(message.created_at).toDateString()
          const request = message.request_id ? requests[message.request_id] : undefined
          return (
            <div key={message.id}>
              {showDay && (
                <p className="my-2 text-center text-[12.5px] font-semibold uppercase tracking-wide text-slate-400">
                  {dayLabel(message.created_at)}
                </p>
              )}
              {request ? (
                <div className="flex justify-start">
                  <RequestCard
                    request={request}
                    isOwner={request.owner_id === user?.id}
                    onReply={guest ? undefined : () => composerRef.current?.focus()}
                    onStatus={(status) => void changeStatus(request.id, status)}
                  />
                </div>
              ) : (
                <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                  <div
                    className={cn(
                      'max-w-[85%] rounded-2xl px-3.5 py-2 text-[15.5px] leading-snug shadow-sm',
                      mine ? 'bg-brand-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-900/5',
                    )}
                  >
                    <p className="whitespace-pre-line break-words">{message.body}</p>
                    <p className={cn('mt-1 text-right text-[12px]', mine ? 'text-white/70' : 'text-slate-400')}>
                      {message.is_auto ? 'автоответ · ' : ''}
                      {clock(message.created_at)}
                      {mine && message.read_at ? ' · прочитано' : ''}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {error && (
        <p className={cn('mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[14px] text-rose-700', isDesktop && 'mx-4')}>
          {error}
        </p>
      )}

      {guest ? (
        <p
          className={cn(
            'mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[14px] leading-snug text-amber-800 ring-1 ring-amber-100',
            isDesktop && 'mx-4 mb-3',
          )}
        >
          Заявка отправлена без регистрации - ответить в чате нельзя. Позвоните по номеру из заявки.
        </p>
      ) : (
      <>
      <div className={cn('flex items-end gap-2', isDesktop ? 'mx-4 mt-3' : 'mt-3')}>
        <textarea
          ref={composerRef}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              void submit()
            }
          }}
          rows={2}
          maxLength={2000}
          placeholder="Написать сообщение…"
          className="field flex-1 resize-none py-2.5"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={sending || !text.trim()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-sm transition active:scale-95 disabled:opacity-50"
          aria-label="Отправить"
        >
          {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
        </button>
      </div>
      <p className={cn('mt-1 text-[12.5px] text-slate-400', isDesktop && 'mx-4 mb-3')}>
        Enter - отправить, Shift+Enter - новая строка
      </p>
      </>
      )}
    </div>
  )

  if (isDesktop) {
    return <MessagesDesktopShell>{body}</MessagesDesktopShell>
  }

  return <div className="mx-auto flex w-full max-w-[760px] flex-col px-4 pb-6 pt-3 lg:px-6">{body}</div>
}
