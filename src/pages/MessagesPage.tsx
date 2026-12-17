import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useUnreadMessages } from '../hooks/useUnreadMessages'
import { MessageListPane } from '../components/messages/MessageListPane'
import { ChatPlaceholder, MessagesDesktopShell } from '../components/messages/MessagesDesktopShell'

export function MessagesPage() {
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const unread = useUnreadMessages()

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
        <p className="text-[19px] font-extrabold text-slate-900">Войдите, чтобы видеть сообщения</p>
        <Link to="/profile" className="btn-primary mx-auto mt-5 inline-flex px-5">
          Перейти в профиль
        </Link>
      </div>
    )
  }

  if (isDesktop) {
    return (
      <MessagesDesktopShell>
        <ChatPlaceholder />
      </MessagesDesktopShell>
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
        <h1 className="text-[21px] font-extrabold tracking-tight text-slate-900">Сообщения</h1>
        {unread > 0 && (
          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[12.5px] font-bold text-white">{unread}</span>
        )}
      </div>

      <MessageListPane />
    </div>
  )
}
