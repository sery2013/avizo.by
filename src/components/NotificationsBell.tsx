import { Bell, CheckCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { markAllNotificationsRead, markNotificationRead } from '../lib/reports'
import type { AppNotification } from '../lib/types'
import { cn, formatDateShort } from '../lib/utils'

export function NotificationsBell() {
  const { count, items, loading, reload } = useNotifications()
  const { isAdmin } = useAuth()
  const [open, setOpen] = useState(false)
  const [popup, setPopup] = useState<AppNotification | null>(null)
  const seenRef = useRef<Set<string>>(new Set())
  const readyRef = useRef(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const fresh = items.filter((item) => !seenRef.current.has(item.id))
    for (const item of items) seenRef.current.add(item.id)
    if (!readyRef.current) {
      if (items.length || !loading) readyRef.current = true
      return
    }
    const newest = fresh.find((item) => !item.read_at)
    if (newest) setPopup(newest)
  }, [items, loading])

  useEffect(() => {
    if (!popup) return
    const timer = window.setTimeout(() => setPopup(null), 10_000)
    return () => window.clearTimeout(timer)
  }, [popup])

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
      {popup && (
        <Link
          to={popup.link ?? '/profile/reports'}
          onClick={() => {
            void markNotificationRead(popup.id)
            void reload()
            setPopup(null)
          }}
          className="fixed inset-x-0 bottom-24 z-[130] mx-auto flex w-full max-w-[420px] items-start gap-2.5 rounded-2xl bg-white px-3.5 py-3 text-slate-900 shadow-xl ring-1 ring-slate-900/10 dark:bg-slate-800 dark:text-white dark:ring-white/10 lg:bottom-6"
        >
          <Bell size={17} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-300" />
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-bold text-slate-900 dark:text-white">{popup.title}</span>
            {popup.body && (
              <span className="mt-0.5 line-clamp-2 block text-[14px] leading-snug text-slate-600 dark:text-slate-300">
                {popup.body}
              </span>
            )}
            <span className="mt-1 block text-[13px] font-semibold text-brand-700 dark:text-brand-300">Открыть</span>
          </span>
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setPopup(null)
            }}
            aria-label="Закрыть"
            className="shrink-0 rounded-full p-0.5 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-white"
          >
            <X size={15} />
          </button>
        </Link>
      )}
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value)
          if (!open) void reload()
        }}
        title="Уведомления"
        aria-label={count > 0 ? `Уведомления: ${count} новых` : 'Уведомления'}
        className={cn(
          'inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-white px-2 text-[14px] font-semibold text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition active:scale-95',
          (count > 0 || open) && 'text-brand-700 ring-brand-200',
        )}
      >
        <Bell size={17} className="shrink-0" />
        <span className={cn('tabular-nums leading-none', count > 0 ? 'text-rose-600' : 'text-slate-400')}>
          {count > 9 ? '9+' : count}
        </span>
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
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold text-slate-900">{item.title}</span>
                      {(item.amount ?? 1) > 1 && (
                        <span className="shrink-0 rounded-full bg-brand-100 px-1.5 py-0.5 text-[10.5px] font-bold text-brand-700">
                          +{(item.amount ?? 1) - 1}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[11.5px] text-slate-400">{formatDateShort(item.created_at)}</span>
                  </span>
                  {item.body && (
                    <span className="line-clamp-2 text-[12.5px] leading-snug text-slate-500">{item.body}</span>
                  )}
                </button>
              ))
            )}
          </div>
          <Link
            to={isAdmin ? '/admin?tab=reports' : '/profile/reports'}
            onClick={() => setOpen(false)}
            className="block border-t border-slate-100 px-3.5 py-2.5 text-center text-[13px] font-semibold text-brand-700 hover:bg-slate-50"
          >
            {isAdmin ? 'Все жалобы в админке' : 'Мои обращения'}
          </Link>
        </div>
      )}
    </div>
  )
}
