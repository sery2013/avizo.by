import type { ReactNode } from 'react'
import { useMatch, useNavigate } from 'react-router-dom'
import { ArrowLeft, MessageSquare } from 'lucide-react'
import { MessageListPane, type ActiveThread } from './MessageListPane'

export function MessagesDesktopShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const match = useMatch('/profile/messages/:kind/:listingId/:peerId')
  const params = match?.params
  const active: ActiveThread | null =
    params?.kind && params.listingId && params.peerId
      ? { kind: params.kind, listingId: params.listingId, peerId: params.peerId }
      : null

  return (
    <div className="mx-auto w-full max-w-[1170px] px-4 pb-6 pt-3 lg:px-6">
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
      </div>

      <div className="mt-3 grid h-[calc(100dvh-170px)] min-h-[520px] grid-cols-[340px_1fr] overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-900/5">
        <div className="min-h-0 border-r border-slate-100">
          <MessageListPane embedded active={active} />
        </div>
        <div className="flex min-h-0 flex-col bg-slate-50/40">{children}</div>
      </div>
    </div>
  )
}

export function ChatPlaceholder() {
  return (
    <div className="grid flex-1 place-items-center px-6 text-center">
      <div>
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-300 shadow-sm ring-1 ring-slate-900/5">
          <MessageSquare size={22} />
        </span>
        <p className="mt-3 text-[16px] font-semibold text-slate-700">Выберите диалог</p>
        <p className="mt-1 max-w-[260px] text-[14.5px] text-slate-500">
          Слева собраны переписки по объявлениям. Откройте любую, чтобы ответить.
        </p>
      </div>
    </div>
  )
}
