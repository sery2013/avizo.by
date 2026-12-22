import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, X } from 'lucide-react'
import { getSupabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { useSiteSettings } from './useSiteSettings'
import { playChime, unlockAudio, vibrateAlert } from '../lib/notify'
import type { Message } from '../lib/messages'

export const MESSAGE_EVENT = 'citypulse:message'

function threadPath(message: Message): string {
  const peer = message.from_user ?? `guest-${message.request_id ?? ''}`
  return `/profile/messages/${message.listing_kind}/${message.listing_id}/${peer}`
}

export function MessageNotifications() {
  const { user } = useAuth()
  const { settings } = useSiteSettings()
  const soundEnabled = settings?.notify_sound_enabled ?? true
  const popupEnabled = settings?.notify_popup_enabled ?? true
  const [pending, setPending] = useState<Message | null>(null)

  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  useEffect(() => {
    if (!pending) return
    const timer = window.setTimeout(() => setPending(null), 12_000)
    return () => window.clearTimeout(timer)
  }, [pending])

  useEffect(() => {
    if (!user) return
    const client = getSupabase()
    const channel = client
      .channel(`inbox-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `to_user=eq.${user.id}` },
        (payload) => {
          const message = payload.new as Message
          if (soundEnabled) playChime()
          vibrateAlert()
          window.dispatchEvent(new CustomEvent<Message>(MESSAGE_EVENT, { detail: message }))
          if (popupEnabled) setPending(message)
        },
      )
      .subscribe()

    return () => {
      void client.removeChannel(channel)
    }
  }, [user, soundEnabled, popupEnabled])

  if (!pending) return null

  const message = pending

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[130] mx-auto flex w-full max-w-[480px] px-4">
      <Link
        to={threadPath(message)}
        onClick={() => setPending(null)}
        className="pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl bg-white px-3.5 py-3 text-slate-900 shadow-xl ring-1 ring-slate-900/10 transition active:scale-[.99] dark:bg-slate-800 dark:text-white dark:ring-white/10"
      >
        <Bell size={17} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-300" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-bold text-slate-900 dark:text-white">
            {message.request_id ? 'Новая заявка' : message.from_name || 'Новое сообщение'}
          </span>
          <span className="mt-0.5 block text-[15px] leading-snug text-slate-600 dark:text-slate-300">
            {message.body.slice(0, 120)}
          </span>
          <span className="mt-1 block text-[13.5px] font-semibold text-brand-700 dark:text-brand-300">
            Открыть переписку →
          </span>
        </span>
        <button
          type="button"
          aria-label="Закрыть уведомление"
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setPending(null)
          }}
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-white/70"
        >
          <X size={13} />
        </button>
      </Link>
    </div>
  )
}
