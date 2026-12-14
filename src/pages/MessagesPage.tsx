import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, MessageSquare } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { MESSAGE_EVENT } from '../hooks/MessageNotifications'
import { fetchMessages, fetchPeerInfo, groupThreads, presenceLabel, type Message, type PeerInfo } from '../lib/messages'
import { cn, formatDate, initials } from '../lib/utils'

const KIND_PATH: Record<string, string> = {
  apartment: 'apartment',
  service: 'service',
  deal: 'deal',
}

export function MessagesPage() {
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [items, setItems] = useState<Message[] | null>(null)
  const [tab, setTab] = useState<'inbox' | 'sent'>('inbox')
  const [peers, setPeers] = useState<Record<string, PeerInfo>>({})

  useEffect(() => {
    if (!user) {
      setItems(null)
      return
    }
    let active = true
    const load = () =>
      fetchMessages()
        .then((list) => {
          if (active) setItems(list)
        })
        .catch(() => {
          if (active) setItems([])
        })
    void load()

    const handler = () => void load()
    window.addEventListener(MESSAGE_EVENT, handler)
    const timer = window.setInterval(load, 45_000)
    return () => {
      active = false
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
    let active = true
    const load = () =>
      fetchPeerInfo(peerIds).then((map) => {
        if (active) setPeers(map)
      })
    void load()
    const timer = window.setInterval(load, 60_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, peerKey])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 pt-4">
        <div className="skeleton h-12 rounded-2xl" />
        <div className="skeleton mt-3 h-24 rounded-2xl" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-16 text-center">
        <p className="text-[17px] font-extrabold text-slate-900">Войдите, чтобы видеть сообщения</p>
        <Link to="/profile" className="btn-primary mx-auto mt-5 inline-flex px-5">
          Перейти в профиль
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pb-8 pt-4 lg:px-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          aria-label="Назад"
          className="grid h-9 w-9 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-[19px] font-extrabold tracking-tight text-slate-900">Сообщения</h1>
        {unread > 0 && (
          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10.5px] font-bold text-white">{unread}</span>
        )}
      </div>

      <div className="mt-3 flex gap-2">
        {(['inbox', 'sent'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              tab === key
                ? 'rounded-full bg-slate-900 px-4 py-1.5 text-[12.5px] font-semibold text-white'
                : 'rounded-full bg-white px-4 py-1.5 text-[12.5px] font-semibold text-slate-500 ring-1 ring-slate-900/5'
            }
          >
            {key === 'inbox' ? 'Полученные' : 'Отправленные'}
          </button>
        ))}
      </div>

      <div className="mt-3 space-y-2.5">
        {items === null && <div className="skeleton h-20 rounded-2xl" />}
        {items !== null && !visible.length && (
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-900/5">
            <MessageSquare size={22} className="mx-auto text-slate-300" />
            <p className="mt-2 text-[13.5px] font-semibold text-slate-700">
              {tab === 'inbox' ? 'Пока никто не написал' : 'Вы ещё не писали'}
            </p>
            <p className="mt-1 text-[12px] text-slate-500">
              Переписка по объявлениям появится здесь - отвечать можно прямо в чате.
            </p>
          </div>
        )}

        {visible.map((thread) => {
          const info = peers[thread.peerId]
          const state = presenceLabel(info?.lastSeen)
          const peerName = info?.name || thread.peerName
          const mine = thread.last.from_user === user.id
          return (
            <button
              key={thread.key}
              type="button"
              onClick={() =>
                navigate(
                  `/profile/messages/${KIND_PATH[thread.kind] ?? 'apartment'}/${thread.listingId}/${thread.peerId}`,
                )
              }
              className="block w-full rounded-2xl bg-white p-3.5 text-left shadow-sm ring-1 ring-slate-900/5 transition active:scale-[.995]"
            >
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                  {info?.avatarUrl ? (
                    <img src={info.avatarUrl} alt={peerName || ''} className="h-9 w-9 object-cover" />
                  ) : (
                    initials(peerName, null)
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-slate-800">
                    {peerName || (mine ? 'Получатель' : 'Пользователь')}
                    {!mine && (
                      <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                        <span
                          className={cn(
                            'inline-block h-1.5 w-1.5 rounded-full',
                            state.online ? 'bg-emerald-500' : 'bg-slate-300',
                          )}
                        />
                        {state.text}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-slate-600">
                    {mine ? 'Вы: ' : ''}
                    {thread.last.body}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-[10.5px] text-slate-400">{formatDate(thread.last.created_at)}</span>
                  {thread.unread > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {thread.unread}
                    </span>
                  )}
                  <ChevronRight size={14} className="text-slate-300" />
                </div>
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 truncate text-[11.5px] text-slate-400">
                <span className="truncate">{thread.listingTitle || 'Объявление'}</span>
                {mine && thread.last.read_at && (
                  <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600">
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
