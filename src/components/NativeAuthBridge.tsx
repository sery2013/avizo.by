import { useEffect, useRef, useState } from 'react'
import { Loader2, Smartphone } from 'lucide-react'
import { SUPABASE_ANON_KEY, SUPABASE_URL, getSupabase, yandexAuthStartUrl } from '../lib/supabase'
import {
  authCallbackUrl,
  clearNativeAuthPending,
  markNativeAuthPending,
  type NativeAuthProvider,
} from '../lib/nativeAuth'

type Step = NativeAuthProvider | 'done'

const LABELS: Record<NativeAuthProvider, string> = {
  google: 'Google',
  yandex: 'Яндекс',
  telegram: 'Telegram',
}

/** Куда вернуть браузер после входа: та же страница-мост, но с отметкой «готово». */
function doneUrl(provider: NativeAuthProvider): string {
  return `${window.location.origin}/?native_auth=done&provider=${provider}`
}

/** Числовой id бота из BotFather: виджет Telegram отдаёт его в своей разметке. */
const TELEGRAM_BOT_ID = ((import.meta.env.VITE_TELEGRAM_BOT_ID as string | undefined) || '8655416263').trim()

/**
 * Прямая страница входа Telegram. Виджет открывает её во всплывающем окне,
 * а во встроенном браузере Android окна не открываются, поэтому идём напрямую.
 */
function telegramLoginUrl(returnTo: string): string {
  const url = new URL('https://oauth.telegram.org/auth')
  url.searchParams.set('bot_id', TELEGRAM_BOT_ID)
  url.searchParams.set('origin', window.location.origin)
  url.searchParams.set('request_access', 'write')
  url.searchParams.set('return_to', returnTo)
  return url.toString()
}

/** Telegram возвращает данные входа в адресе: #tgAuthResult=<base64 JSON>. */
function decodeTelegramUser(raw: string): Record<string, unknown> {
  const base64 = raw.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
}

async function telegramTokenHash(user: Record<string, unknown>): Promise<string> {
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
  if (!response.ok || !data.token_hash) throw new Error(data.error || 'Telegram не подтвердил вход')
  return data.token_hash
}

/**
 * Страница-мост для входа из приложения. Приложение открывает её в системном
 * браузере: тут проходит OAuth, сессия поднимается на сайте, а затем браузер
 * возвращает пользователя в приложение по схеме by.avizo.app://auth-callback.
 */
export function NativeAuthBridge({ step, pending }: { step: Step; pending: NativeAuthProvider | null }) {
  const urlProvider = new URLSearchParams(window.location.search).get('provider') as NativeAuthProvider | null
  const provider: NativeAuthProvider | null = step === 'done' ? (pending ?? urlProvider) : (step as NativeAuthProvider)
  const [status, setStatus] = useState<'working' | 'ready' | 'error'>('working')
  const [callback, setCallback] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (step === 'done' || started.current) return
    started.current = true
    markNativeAuthPending(step)
    if (step === 'google') {
      void getSupabase()
        .auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: doneUrl('google'), scopes: 'email profile' },
        })
        .catch(() => setStatus('error'))
      return
    }
    if (step === 'telegram') {
      window.location.replace(telegramLoginUrl(doneUrl('telegram')))
      return
    }
    window.location.replace(yandexAuthStartUrl(doneUrl('yandex')))
  }, [step])

  useEffect(() => {
    if (step !== 'done' && step !== 'telegram') return
    const sb = getSupabase()
    let finished = false

    const finish = (session: { access_token: string; refresh_token: string } | null) => {
      if (!session || finished) return
      finished = true
      const url = authCallbackUrl(session.access_token, session.refresh_token, provider ?? '')
      setCallback(url)
      setStatus('ready')
      clearNativeAuthPending()
      window.location.href = url
    }

    const telegramResult = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('tgAuthResult')
    if (telegramResult) {
      void (async () => {
        try {
          const tokenHash = await telegramTokenHash(decodeTelegramUser(telegramResult))
          const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })
          if (error) throw error
        } catch {
          setStatus('error')
        }
      })()
    }

    void sb.auth.getSession().then(({ data }) => finish(data.session))
    const { data } = sb.auth.onAuthStateChange((_event, session) => finish(session))

    const timer =
      step === 'done'
        ? window.setTimeout(() => {
            if (!finished) setStatus('error')
          }, 20000)
        : undefined

    return () => {
      finished = true
      data.subscription.unsubscribe()
      if (timer) window.clearTimeout(timer)
    }
  }, [step, provider])

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-[420px] rounded-3xl bg-white p-6 text-center shadow-[0_24px_60px_-40px_rgba(0,68,255,0.55)] ring-1 ring-slate-100">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-[20px] font-black text-white">
          A
        </div>

        {status === 'ready' ? (
          <>
            <h1 className="mt-4 text-[19px] font-bold text-slate-900">Вход выполнен</h1>
            <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
              Возвращаемся в приложение Avizo BY. Если оно не открылось, нажмите кнопку ниже.
            </p>
            <a
              href={callback ?? '#'}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-[16px] font-semibold text-white transition hover:bg-brand-700"
            >
              <Smartphone size={18} />
              Открыть приложение
            </a>
          </>
        ) : status === 'error' ? (
          <>
            <h1 className="mt-4 text-[19px] font-bold text-slate-900">Не удалось войти</h1>
            <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
              Вернитесь в приложение и попробуйте снова. Если ошибка повторится, войдите по email.
            </p>
            <a
              href={`/?native_auth=${provider ?? 'google'}`}
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-brand-600 px-4 py-3 text-[16px] font-semibold text-white transition hover:bg-brand-700"
            >
              Попробовать снова
            </a>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-[19px] font-bold text-slate-900">
              {provider ? `Вход через ${LABELS[provider]}` : 'Вход'}
            </h1>
            <p className="mt-1 flex items-center justify-center gap-2 text-[14px] leading-relaxed text-slate-500">
              <Loader2 size={16} className="animate-spin text-brand-600" />
              Проверяем вход и возвращаемся в приложение…
            </p>
          </>
        )}

        <a href="/" className="mt-5 inline-block text-[13px] text-slate-400 transition hover:text-brand-600">
          Перейти на сайт Avizo BY
        </a>
      </div>
    </div>
  )
}
