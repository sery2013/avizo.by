import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { SUPABASE_ANON_KEY, SUPABASE_URL, getSupabase } from '../lib/supabase'

interface TelegramUser {
  id: number
  first_name?: string
  last_name?: string
  username?: string
  photo_url?: string
  auth_date: number
  hash: string
}

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramUser) => void
  }
}

/**
 * Кнопка Telegram Login Widget. Виджет рисует свой iframe, поэтому обёртка
 * нужна только для позиционирования. Вход подтверждает edge-функция
 * telegram-auth: проверяет подпись и выдаёт одноразовый token_hash.
 */
export function TelegramLoginButton({
  bot,
  onError,
}: {
  /** username бота без @; берётся из настроек в админке */
  bot: string
  onError?: (message: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const node = container.current
    if (!bot || !node) return

    const signIn = async (user: TelegramUser) => {
      setBusy(true)
      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/telegram-auth`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify(user),
        })
        const data = (await response.json().catch(() => ({}))) as { token_hash?: string; error?: string }
        if (!response.ok || !data.token_hash) throw new Error(data.error || 'Не удалось войти через Telegram')
        const { error } = await getSupabase().auth.verifyOtp({ token_hash: data.token_hash, type: 'magiclink' })
        if (error) throw error
      } catch (error) {
        onError?.(error instanceof Error ? error.message : 'Не удалось войти через Telegram')
      } finally {
        setBusy(false)
      }
    }

    window.onTelegramAuth = signIn
    const script = document.createElement('script')
    script.src = 'https://telegram.org/js/telegram-widget.js?22'
    script.async = true
    script.setAttribute('data-telegram-login', bot)
    script.setAttribute('data-size', 'large')
    script.setAttribute('data-radius', '12')
    script.setAttribute('data-userpic', 'false')
    script.setAttribute('data-request-access', 'write')
    script.setAttribute('data-onauth', 'onTelegramAuth(user)')
    node.appendChild(script)

    return () => {
      script.remove()
      delete window.onTelegramAuth
    }
  }, [bot, onError])

  if (!bot) return null

  return (
    <div className="relative flex justify-center">
      <div ref={container} />
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/80">
          <Loader2 size={18} className="animate-spin text-brand-600" />
        </div>
      )}
    </div>
  )
}
