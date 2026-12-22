import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, MessageSquare } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { MESSAGE_EVENT } from '../../hooks/MessageNotifications'
import {
  fetchMessages,
  fetchPeerInfo,
  groupThreads,
  isGuestPeer,
  presenceLabel,
  type Message,
  type PeerInfo,
} from '../../lib/messages'
import { VerifiedBadge } from '../VerifiedBadge'
import { cn, formatDate, initials } from '../../lib/utils'

const KIND_PATH: Record<string, string> = {
  apartment: 'apartment',
  service: 'service',
  deal: 'deal',
}

export type ActiveThread = { kind: string; listingId: string; peerId: string }

type Props = {
  embedded?: boolean
  active?: ActiveThread | null
}

export function MessageListPane({ embedded = false, active = null }: Props) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [items, setItems] = useState<Message[] | null>(null)
  const [tab, setTab] = useState<'inbox' | 'sent'>('inbox')
  const [peers, setPeers] = useState<Record<string, PeerInfo>>({})

  useEffect(() => {
    if (!user) {
      setItems(null)
      return
    }
    let alive = true
    const load = () =>
      fetchMessages()
        .then((list) => {
          if (alive) setItems(list)
        })
        .catch(() => {
          if (alive) setItems([])
        })
    void load()

    const handler = () => void load()
    window.addEventListener(MESSAGE_EVENT, handler)
    const timer = window.setInterval(load, 45_000)
    return () => {
      alive = false
      window.removeEventListener(MESSAGE_EVENT, handler)
      window.clearInterval(timer)
    }
  }, [user])

  const threads = useMemo(() => (items && user ? groupThreads(items, user.id) : []), [items, user])

  const visible = threads.filter((thread) =>
    tab === 'inbox' ? thread.last.to_user === user?.id : thread.last.from_user === user?.id,
  )
  const unread = threads.filter((thread) => thread.unread > 0).length

  const peerIds = threads.map((thread) => thread.peerId)
  const peerKey = peerIds.join(',')

  useEffect(() => {
    if (!user || !peerIds.length) return
    let alive = true
    const load = () =>
      fetchPeerInfo(peerIds).then((map) => {
        if (alive) setPeers(map)
      })
    void load()
    const timer = window.setInterval(load, 60_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, peerKey])

  return (
    <div className={cn('flex min-h-0 flex-col', embedded && 'h-full')}>
      {embedded && (
        <div className="flex items-center gap-2 px-4 pb-1 pt-4">
          <h2 className="text-[19px] font-extrabold tracking-tight text-slate-900">Сообщения</h2>
          {unread > 0 && (
            <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[12.5px] font-bold text-white">{unread}</span>
          )}
        </div>
      )}

      <div className={cn('flex gap-2', embedded ? 'px-4 pb-2 pt-2' : 'mt-3')}>
        {(['inbox', 'sent'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              tab === key
                ? 'rounded-full bg-slate-900 px-4 py-1.5 text-[14.5px] font-semibold text-white'
                : 'rounded-full bg-white px-4 py-1.5 text-[14.5px] font-semibold text-slate-500 ring-1 ring-slate-900/5'
            }
          >
            {key === 'inbox' ? 'Полученные' : 'Отправленные'}
          </button>
        ))}
      </div>

      <div className={cn('min-h-0 flex-1 space-y-2.5 overflow-y-auto', embedded ? 'px-2 pb-3' : 'mt-3')}>
        {items === null && <div className="skeleton h-20 rounded-2xl" />}
        {items !== null && !visible.length && (
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-900/5">
            <MessageSquare size={22} className="mx-auto text-slate-300" />
            <p className="mt-2 text-[15.5px] font-semibold text-slate-700">
              {tab === 'inbox' ? 'Пока никто не написал' : 'Вы ещё не писали'}
            </p>
            <p className="mt-1 text-[14px] text-slate-500">
              Переписка по объявлениям появится здесь - отвечать можно прямо в чате.
            </p>
          </div>
        )}

        {visible.map((thread) => {
          const guest = isGuestPeer(thread.peerId)
          const info = peers[thread.peerId]
          const state = presenceLabel(info?.lastSeen)
          const peerName = info?.name || thread.peerName || (guest ? 'Заявка без регистрации' : null)
          const mine = thread.last.from_user === user?.id
          const threadKind = KIND_PATH[thread.kind] ?? 'apartment'
          const isActive =
            !!active &&
            active.kind === threadKind &&
            active.listingId === thread.listingId &&
            active.peerId === thread.peerId
          return (
            <button
              key={thread.key}
              type="button"
              onClick={() => navigate(`/profile/messages/${threadKind}/${thread.listingId}/${thread.peerId}`)}
              className={cn(
                'block w-full rounded-2xl p-3.5 text-left transition active:scale-[.995]',
                isActive
                  ? 'bg-brand-50 ring-1 ring-brand-200'
                  : embedded
                    ? 'bg-white ring-1 ring-transparent hover:bg-slate-50'
                    : 'bg-white shadow-sm ring-1 ring-slate-900/5',
              )}
            >
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">
                  {info?.avatarUrl ? (
                    <img src={info.avatarUrl} alt={peerName || ''} className="h-9 w-9 object-cover" />
                  ) : (
                    initials(peerName, null)
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-1.5 text-[15.5px] font-semibold text-slate-800">
                    <span className="min-w-0 flex-1 truncate">{peerName || (mine ? 'Получатель' : 'Пользователь')}</span>
                    {!mine && info?.verified && (
                      <span className="shrink-0">
                        <VerifiedBadge />
                      </span>
                    )}
                    {!mine && (
                      <span className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-slate-400">
                        <span
                          className={cn(
                            'inline-block h-1.5 w-1.5 rounded-full',
                            guest ? 'bg-amber-400' : state.online ? 'bg-emerald-500' : 'bg-slate-300',
                          )}
                        />
                        {guest ? 'с сайта' : state.text}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[14.5px] leading-snug text-slate-600">
                    {mine ? 'Вы: ' : ''}
                    {thread.last.body}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-[12.5px] text-slate-400">{formatDate(thread.last.created_at)}</span>
                  {thread.unread > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[12px] font-bold text-white">
                      {thread.unread}
                    </span>
                  )}
                  <ChevronRight size={14} className="text-slate-300" />
                </div>
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 truncate text-[13.5px] text-slate-400">
                <span className="truncate">{thread.listingTitle || 'Объявление'}</span>
                {mine && thread.last.read_at && (
                  <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[12px] font-semibold text-emerald-600">
                    прочитано
                  </span>
                )}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}
