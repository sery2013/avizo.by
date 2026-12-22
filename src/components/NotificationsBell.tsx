import { Bell, CheckCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNotifications } from '../hooks/useNotifications'
import { markAllNotificationsRead, markNotificationRead } from '../lib/reports'
import { cn, formatDateShort } from '../lib/utils'

export function NotificationsBell() {
  const { count, items, reload } = useNotifications()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const openItem = async (id: string, link: string | null) => {
    setOpen(false)
    await markNotificationRead(id)
    void reload()
    if (link) navigate(link)
  }

  const readAll = async () => {
    await markAllNotificationsRead()
    void reload()
  }

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value)
          if (!open) void reload()
        }}
        aria-label={count > 0 ? `Уведомления: ${count} новых` : 'Уведомления'}
        className={cn(
          'relative inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition active:scale-95',
          count > 0 && 'text-brand-700 ring-brand-200',
        )}
      >
        <Bell size={17} />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-slate-50">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-[320px] overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-900/10">
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <p className="text-[14px] font-bold text-slate-900">Уведомления</p>
            {count > 0 && (
              <button
                type="button"
                onClick={() => void readAll()}
                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-700"
              >
                <CheckCheck size={14} />
                Прочитать все
              </button>
            )}
          </div>
          <div className="max-h-[360px] overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-3.5 py-6 text-center text-[13.5px] text-slate-500">Пока пусто</p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void openItem(item.id, item.link)}
                  className={cn(
                    'flex w-full flex-col items-start gap-0.5 border-b border-slate-100 px-3.5 py-2.5 text-left transition last:border-0 hover:bg-slate-50',
                    !item.read_at && 'bg-brand-50/40',
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="truncate text-[13.5px] font-semibold text-slate-900">{item.title}</span>
                    <span className="shrink-0 text-[11.5px] text-slate-400">{formatDateShort(item.created_at)}</span>
                  </span>
                  {item.body && (
                    <span className="line-clamp-2 text-[12.5px] leading-snug text-slate-500">{item.body}</span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
