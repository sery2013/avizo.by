import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Lock, Mail, MailCheck, Send } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { authErrorMessage, useAuth, YANDEX_PROVIDER } from '../hooks/useAuth'
import { useCooldown } from '../hooks/useCooldown'
import { MailRequestError, mailErrorMessage } from '../lib/authMail'
import { TELEGRAM_BOT } from '../lib/supabase'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { TelegramLoginButton } from './TelegramLoginButton'
import { useToast } from '../hooks/useToast'
import { getEnabledAuthProviders } from '../lib/supabase'
import { isNativeApp, startNativeAuth } from '../lib/nativeAuth'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.4a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3a7.2 7.2 0 0 1-10.7-3.8H1.3v3.1A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8Z"
      />
    </svg>
  )
}

function YandexIcon() {
  return (
    <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-[#FC3F1D] text-[13px] font-bold text-white">
      Я
    </span>
  )
}

import { TurnstileWidget, turnstileEnvKey, useTurnstileToken } from './TurnstileWidget'

export function AuthSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const {
    signInWithGoogle,
    signInWithYandex,
    signInWithPassword,
    signUpWithPassword,
    resendConfirmation,
    verifyEmailCode,
    sendPasswordReset,
    user,
  } = useAuth()
  const { show } = useToast()
  const captcha = useTurnstileToken()
  const { settings } = useSiteSettings()
  const telegramBot = (settings?.telegram_bot || TELEGRAM_BOT).trim()
  const turnstileKey = (settings?.turnstile_site_key || turnstileEnvKey).trim()
  const captchaOn = Boolean(turnstileKey)
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin')
  const [resetSent, setResetSent] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<'google' | 'yandex' | 'password' | 'magic' | 'telegram' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [providers, setProviders] = useState<string[]>([])
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const resendCooldown = useCooldown(60)
  const resetCooldown = useCooldown(60)

  useEffect(() => {
    if (!open) return
    let alive = true
    void getEnabledAuthProviders().then((list) => {
      if (alive) setProviders(list)
    })
    return () => {
      alive = false
    }
  }, [open])

  const googleEnabled = providers.includes('google')
  const yandexEnabled =
    Boolean((settings?.yandex_client_id || '').trim()) ||
    providers.includes('yandex') ||
    providers.includes(YANDEX_PROVIDER)
  const hasOAuth = googleEnabled || yandexEnabled

  useEffect(() => {
    if (user && open) onClose()
  }, [user, open, onClose])

  useEffect(() => {
    if (!open) {
      setError(null)
      setBusy(null)
      setPendingEmail(null)
      setCode('')
      setMode('signin')
      setResetSent(false)
      setNotice(null)
    }
  }, [open])

  const describe = (actionError: unknown) =>
    actionError instanceof MailRequestError ? mailErrorMessage(actionError) : authErrorMessage(actionError)

  const run = async (
    kind: 'google' | 'yandex' | 'password' | 'telegram',
    action: () => Promise<void>,
  ) => {
    setBusy(kind)
    setError(null)
    try {
      await action()
    } catch (actionError) {
      const message = describe(actionError)
      setError(message)
      captcha.reset()
      if (message.includes('не подтверждён')) setPendingEmail(email.trim())
    } finally {
      setBusy(null)
    }
  }

  const handlePassword = async () => {
    setNotice(null)
    if (!email.trim() || !email.includes('@')) {
      setError('Укажите корректный email')
      return
    }
    if (password.length < 6) {
      setError('Пароль должен быть не короче 6 символов')
      return
    }
    if (captchaOn && !captcha.token) {
      setError('Подтвердите, что вы не робот')
      return
    }
    await run('password', async () => {
      if (mode === 'signin') {
        await signInWithPassword(email, password, captcha.token)
        show('Вы вошли в аккаунт', 'success')
        onClose()
      } else {
        const notice = await signUpWithPassword(email, password, captcha.token)
        if (notice) {
          setError(null)
          setPendingEmail(email.trim())
          show(notice, 'info')
        } else {
          show('Аккаунт создан', 'success')
          onClose()
        }
      }
    })
  }

  const handleReset = async () => {
    setNotice(null)
    if (!email.trim() || !email.includes('@')) {
      setError('Укажите корректный email')
      return
    }
    if (captchaOn && !captcha.token) {
      setError('Подтвердите, что вы не робот')
      return
    }
    await run('password', async () => {
      const sent = await sendPasswordReset(email, captcha.token)
      setResetSent(true)
      resetCooldown.start()
      show(sent, 'success')
    })
  }

  return (
    <Sheet open={open} onClose={onClose} title="Вход в Avizo BY" subtitle="Избранное, объявления и отзывы - в одном аккаунте">
      <div className="px-5 pb-7">
        {pendingEmail ? (
          <div>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
              <MailCheck size={22} />
            </div>
            <h3 className="mt-3 text-[18px] font-extrabold tracking-tight text-slate-900">Подтвердите почту</h3>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate-600">
              Мы отправили письмо на <span className="font-semibold text-slate-900">{pendingEmail}</span>. Откройте его и
              нажмите «Подтвердить почту» либо введите код ниже.
            </p>
            {notice && (
              <p className="mt-2 rounded-xl bg-brand-50 px-3 py-2 text-[13.5px] leading-relaxed text-brand-700">{notice}</p>
            )}
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[13.5px] leading-relaxed text-amber-800">
              Письма нет? Проверьте папки «Спам» и «Промоакции». Ссылка и код действуют 30 минут, письмо иногда идёт до
              2 минут.
            </p>

            <div className="mt-4 rounded-2xl bg-slate-50 p-3.5">
              <p className="text-[14.5px] font-semibold text-slate-800">Или введите код из письма</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">
                Подойдёт, если ссылка не открывается или вы читаете почту на другом устройстве.
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="field flex-1 text-center text-[20px] font-bold tracking-[0.3em]"
                />
                <button
                  type="button"
                  disabled={verifying || code.length < 4}
                  onClick={async () => {
                    setVerifying(true)
                    try {
                      await verifyEmailCode(pendingEmail, code)
                      setPendingEmail(null)
                      setCode('')
                      if (password) {
                        await signInWithPassword(pendingEmail, password, captcha.token)
                        show('Почта подтверждена, вы вошли в аккаунт', 'success')
                        onClose()
                      } else {
                        setMode('signin')
                        show('Почта подтверждена. Войдите в аккаунт', 'success')
                      }
                    } catch (verifyError) {
                      show(describe(verifyError), 'error')
                    } finally {
                      setVerifying(false)
                    }
                  }}
                  className="btn-primary shrink-0 px-4"
                >
                  {verifying ? <Loader2 size={16} className="animate-spin" /> : 'Войти'}
                </button>
              </div>
            </div>
            <TurnstileWidget key={captcha.round} siteKey={turnstileKey} onToken={captcha.onToken} />
            <button
              type="button"
              disabled={resending || resendCooldown.active}
              onClick={async () => {
                setResending(true)
                try {
                  const sent = await resendConfirmation(pendingEmail, captcha.token)
                  setNotice(sent)
                  resendCooldown.start()
                  show(sent, 'success')
                } catch (resendError) {
                  captcha.reset()
                  show(describe(resendError), 'error')
                } finally {
                  setResending(false)
                }
              }}
              className="btn-primary mt-4 w-full disabled:opacity-60"
            >
              {resending ? <Loader2 size={16} className="animate-spin" /> : null}
              {resending
                ? 'Отправляем…'
                : resendCooldown.active
                  ? `Отправить снова можно через ${resendCooldown.left} с`
                  : 'Отправить письмо снова'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingEmail(null)
                setMode('signin')
              }}
              className="mt-2 w-full rounded-xl py-2.5 text-[15px] font-semibold text-slate-500 transition hover:text-slate-800"
            >
              Я уже подтвердил - войти
            </button>
          </div>
        ) : (
          <>
        {mode !== 'reset' && hasOAuth && (
          <div className="space-y-2.5">
            {googleEnabled && (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void run('google', signInWithGoogle)}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white py-3 text-[16px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {busy === 'google' ? <Loader2 size={18} className="animate-spin" /> : <GoogleIcon />}
                Войти через Google
              </button>
            )}
            {yandexEnabled && (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void run('yandex', signInWithYandex)}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white py-3 text-[16px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {busy === 'yandex' ? <Loader2 size={18} className="animate-spin" /> : <YandexIcon />}
                Войти через Яндекс
              </button>
            )}
          </div>
        )}

        {mode !== 'reset' && telegramBot && (
          <div className="mt-2.5">
            {isNativeApp() ? (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void run('telegram', () => startNativeAuth('telegram'))}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white py-3 text-[16px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {busy === 'telegram' ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} className="text-[#229ED9]" />}
                Войти через Telegram
              </button>
            ) : (
              <TelegramLoginButton bot={telegramBot} onError={(message) => show(message, 'error')} />
            )}
          </div>
        )}

        {mode !== 'reset' && (hasOAuth || telegramBot) && (
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-100" />
            <span className="text-[13px] font-medium uppercase tracking-wide text-slate-400">или по email</span>
            <span className="h-px flex-1 bg-slate-100" />
          </div>
        )}

        <div className="space-y-2.5">
          <label className="relative block">
            <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="field pl-10"
            />
          </label>
          {mode !== 'reset' && (
            <label className="relative block">
              <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Пароль"
                className="field pl-10"
              />
            </label>
          )}

          {mode === 'reset' && (
            <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-slate-600">
              {resetSent
                ? 'Письмо со ссылкой отправлено. Откройте его и задайте новый пароль. Ссылка действует 30 минут, проверьте папку «Спам».'
                : 'Пришлём на эту почту ссылку для сброса пароля. Ссылка действует 30 минут.'}
            </p>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[14.5px] font-medium text-rose-600">{error}</p>
          )}

          <TurnstileWidget key={captcha.round} siteKey={turnstileKey} onToken={captcha.onToken} />

          <button
            type="button"
            disabled={Boolean(busy) || (mode === 'reset' && resetCooldown.active)}
            onClick={() => void (mode === 'reset' ? handleReset() : handlePassword())}
            className="btn-primary w-full disabled:opacity-60"
          >
            {busy === 'password' && <Loader2 size={17} className="animate-spin" />}
            {mode === 'reset'
              ? resetCooldown.active
                ? `Повторить можно через ${resetCooldown.left} с`
                : resetSent
                  ? 'Отправить ссылку ещё раз'
                  : 'Отправить ссылку для сброса'
              : mode === 'signin'
                ? 'Войти'
                : 'Зарегистрироваться'}
          </button>

          {mode === 'signin' && (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => {
                setMode('reset')
                setError(null)
                setNotice(null)
                setResetSent(false)
              }}
              className="w-full rounded-xl py-1.5 text-[14.5px] font-semibold text-slate-500 transition hover:text-slate-800"
            >
              Забыли пароль?
            </button>
          )}
        </div>

        <p className="mt-4 text-center text-[14.5px] text-slate-500">
          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => {
                setMode('signin')
                setResetSent(false)
                setError(null)
              }}
              className="font-semibold text-brand-600"
            >
              Вернуться ко входу
            </button>
          ) : (
            <>
              {mode === 'signin' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'}{' '}
              <button
                type="button"
                onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
                className="font-semibold text-brand-600"
              >
                {mode === 'signin' ? 'Зарегистрироваться' : 'Войти'}
              </button>
            </>
          )}
        </p>

        <p className="mt-5 text-center text-[13px] leading-relaxed text-slate-400">
          Продолжая, вы соглашаетесь с обработкой персональных данных по{' '}
          <Link to="/privacy/" className="font-semibold text-brand-600 hover:underline">
            политике конфиденциальности
          </Link>
          .
        </p>
          </>
        )}
      </div>
    </Sheet>
  )
}
