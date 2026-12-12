import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, MessageSquare } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { fetchMessages, fetchPresence, markRead, presenceLabel, type Message } from '../lib/messages'
import { cn, formatDate } from '../lib/utils'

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
  const [presence, setPresence] = useState<Record<string, string | null>>({})

  useEffect(() => {
    if (!user) {
      setItems(null)
      return
    }
    let active = true
    fetchMessages()
      .then((list) => {
        if (active) setItems(list)
      })
      .catch(() => {
        if (active) setItems([])
      })
    return () => {
      active = false
    }
  }, [user])

  const counterpartIds = (items || [])
    .map((item) => (item.to_user === user?.id ? item.from_user : item.to_user))
    .filter(Boolean)
  const counterpartKey = counterpartIds.join(',')

  useEffect(() => {
    if (!user || !counterpartIds.length) return
    let active = true
    const load = () =>
      fetchPresence(counterpartIds).then((map) => {
        if (active) setPresence(map)
      })
    void load()
    const timer = window.setInterval(load, 60_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, counterpartKey])

  const visible = (items || []).filter((item) =>
    tab === 'inbox' ? item.to_user === user?.id : item.from_user === user?.id,
  )

  useEffect(() => {
    if (!user) return
    const unread = visible.filter((item) => item.to_user === user.id && !item.read_at).map((item) => item.id)
    if (unread.length) void markRead(unread)
  }, [visible, user])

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
              Сообщения по объявлениям появятся здесь.
            </p>
          </div>
        )}
        {visible.map((item) => (
          <Link
            key={item.id}
            to={`/listing/${KIND_PATH[item.listing_kind]}/${item.listing_id}`}
            className="block rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-900/5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="flex min-w-0 items-center gap-1.5 truncate text-[13.5px] font-semibold text-slate-800">
                {tab === 'inbox' ? item.from_name || 'Пользователь' : 'Вы'}
                {tab === 'inbox' && (() => {
                  const state = presenceLabel(presence[item.from_user])
                  return (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                      <span
                        className={cn(
                          'inline-block h-1.5 w-1.5 rounded-full',
                          state.online ? 'bg-emerald-500' : 'bg-slate-300',
                        )}
                      />
                      {state.text}
                    </span>
                  )
                })()}
              </p>
              <span className="shrink-0 text-[11px] text-slate-400">{formatDate(item.created_at)}</span>
            </div>
            <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-slate-600">{item.body}</p>
            <p className="mt-1.5 flex items-center gap-1.5 truncate text-[11.5px] text-slate-400">
              <span className="truncate">{item.listing_title || 'Объявление'}</span>
              {tab === 'sent' && (
                <span
                  className={cn(
                    'shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold',
                    item.read_at ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {item.read_at ? 'Прочитано' : 'Не прочитано'}
                </span>
              )}
            </p>
          </Link>
        ))}
      </div>
    </div>
  )
}
