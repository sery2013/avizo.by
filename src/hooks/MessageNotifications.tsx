import { useEffect } from 'react'
import { getSupabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { useToast } from './useToast'
import { useSiteSettings } from './useSiteSettings'
import { playChime, unlockAudio } from '../lib/notify'
import type { Message } from '../lib/messages'

export const MESSAGE_EVENT = 'citypulse:message'

export function MessageNotifications() {
  const { user } = useAuth()
  const { show } = useToast()
  const { settings } = useSiteSettings()
  const soundEnabled = settings?.notify_sound_enabled ?? true
  const popupEnabled = settings?.notify_popup_enabled ?? true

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
          if (popupEnabled) {
            const author = message.from_name || 'Новое сообщение'
            show(`${author}: ${message.body.slice(0, 80)}`, 'info')
          }
          window.dispatchEvent(new CustomEvent<Message>(MESSAGE_EVENT, { detail: message }))
        },
      )
      .subscribe()

    return () => {
      void client.removeChannel(channel)
    }
  }, [user, soundEnabled, popupEnabled, show])

  return null
}
