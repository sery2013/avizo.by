import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, Loader2, Lock, Mail, MailCheck } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { useAuth } from '../hooks/useAuth'
import { useCooldown } from '../hooks/useCooldown'
import { useToast } from '../hooks/useToast'
import { confirmSignup, MailRequestError, mailErrorMessage } from '../lib/authMail'

type Kind = 'signup' | 'reset'
type Stage = 'idle' | 'confirming' | 'form' | 'done' | 'expired'

/** Ссылки из писем: подтверждение почты (?confirm=) и новый пароль (?reset=). */
export function EmailLinkSheet() {
  const { saveNewPassword, updatePassword, resendConfirmation, sendPasswordReset } = useAuth()
  const { show } = useToast()
  const navigate = useNavigate()
  const [token, setToken] = useState('')
  const [kind, setKind] = useState<Kind>('signup')
  // Запасной путь: ссылка из письма Supabase приходит с токеном во фрагменте адреса.
  const [legacy, setLegacy] = useState(false)
  const [stage, setStage] = useState<Stage>('idle')
  const [error, setError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const cooldown = useCooldown(60)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const params = new URLSearchParams(window.location.search)
    const confirm = params.get('confirm') ?? ''
    const reset = params.get('reset') ?? ''
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    if (!confirm && !reset && hash.get('type') === 'recovery' && hash.get('access_token')) {
      setLegacy(true)
      setKind('reset')
      setStage('form')
      window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`)
      return
    }
    if (!confirm && !reset) return

    setToken(confirm || reset)
    setKind(confirm ? 'signup' : 'reset')
    setStage(confirm ? 'confirming' : 'form')

    // Токен одноразовый: убираем его из адреса, чтобы перезагрузка не давала ошибку.
    params.delete('confirm')
    params.delete('reset')
    const query = params.toString()
    window.history.replaceState({}, document.title, `${window.location.pathname}${query ? `?${query}` : ''}`)
  }, [])

  useEffect(() => {
    if (stage !== 'confirming' || !token) return
    let alive = true
    void (async () => {
      try {
        await confirmSignup({ token })
        if (!alive) return
        setStage('done')
      } catch (confirmError) {
        if (!alive) return
        setError(confirmError instanceof MailRequestError ? mailErrorMessage(confirmError) : null)
        setStage('expired')
      }
    })()
    return () => {
      alive = false
    }
  }, [stage, token])

  const save = useCallback(async () => {
    setError(null)
    if (password.length < 6) {
      setError('Пароль должен быть не короче 6 символов')
      return
    }
    if (password !== repeat) {
      setError('Пароли не совпадают')
      return
    }
    setBusy(true)
    try {
      if (legacy) await updatePassword(password)
      else await saveNewPassword(token, password)
      setStage('done')
      show('Пароль изменён. Войдите с новым паролем', 'success')
    } catch (saveError) {
      if (saveError instanceof MailRequestError && saveError.code === 'link_expired') {
        setStage('expired')
      } else {
        setError(mailErrorMessage(saveError))
      }
    } finally {
      setBusy(false)
    }
  }, [password, repeat, legacy, saveNewPassword, updatePassword, token, show])

  const requestAgain = useCallback(async () => {
    setError(null)
    if (!email.trim() || !email.includes('@')) {
      setError('Укажите корректный email')
      return
    }
    setBusy(true)
    try {
      const sent = kind === 'signup' ? await resendConfirmation(email) : await sendPasswordReset(email)
      setNotice(sent)
      cooldown.start()
    } catch (sendError) {
      setError(mailErrorMessage(sendError))
    } finally {
      setBusy(false)
    }
  }, [cooldown, email, kind, resendConfirmation, sendPasswordReset])

  if (stage === 'idle') return null

  const title =
    stage === 'expired' ? 'Ссылка не подошла' : kind === 'signup' ? 'Подтверждение почты' : 'Новый пароль'
  const subtitle =
    stage === 'expired'
      ? 'Она устарела или уже использована'
      : kind === 'signup'
        ? 'Осталось подтвердить адрес'
        : 'Придумайте пароль и запомните его'

  return (
    <Sheet open onClose={() => setStage('idle')} title={title} subtitle={subtitle}>
      <div className="px-5 pb-7">
        {stage === 'confirming' && (
          <div className="flex items-center gap-2 py-6 text-[15px] font-semibold text-slate-600">
            <Loader2 size={18} className="animate-spin text-brand-600" />
            Подтверждаем почту…
          </div>
        )}

        {stage === 'form' && (
          <div>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
              <KeyRound size={22} />
            </div>
            <div className="mt-3 space-y-2.5">
              <label className="relative block">
                <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Новый пароль"
                  className="field pl-10"
                />
              </label>
              <label className="relative block">
                <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(event) => setRepeat(event.target.value)}
                  placeholder="Повторите пароль"
                  className="field pl-10"
                />
              </label>
              {error && (
                <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[14.5px] font-medium text-rose-600">{error}</p>
              )}
              <button type="button" disabled={busy} onClick={() => void save()} className="btn-primary w-full">
                {busy ? <Loader2 size={17} className="animate-spin" /> : null}
                Сохранить пароль
              </button>
              <button
                type="button"
                onClick={() => setStage('idle')}
                className="w-full rounded-xl py-2.5 text-[15px] font-semibold text-slate-500 transition hover:text-slate-800"
              >
                Не сейчас
              </button>
            </div>
          </div>
        )}

        {stage === 'done' && (
          <div>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
              <MailCheck size={22} />
            </div>
            <p className="mt-3 text-[14.5px] leading-relaxed text-slate-600">
              {kind === 'signup'
                ? 'Почта подтверждена. Теперь можно войти в аккаунт.'
                : 'Пароль изменён. Войдите с новым паролем.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setStage('idle')
                navigate('/profile')
              }}
              className="btn-primary mt-3 w-full"
            >
              Войти
            </button>
          </div>
        )}

        {stage === 'expired' && (
          <div>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
              <Mail size={22} />
            </div>
            {notice ? (
              <p className="mt-3 text-[14.5px] leading-relaxed text-slate-600">
                Новое письмо отправлено на <span className="font-semibold text-slate-900">{email.trim()}</span>. Откройте
                его и перейдите по ссылке.
              </p>
            ) : (
              <>
                <p className="mt-3 text-[14.5px] leading-relaxed text-slate-600">
                  {error ??
                    'Ссылка из письма действует 30 минут и работает один раз. Запросите новую: впишите почту, на которую зарегистрирован аккаунт.'}
                </p>
                <label className="relative mt-3 block">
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
                <button
                  type="button"
                  disabled={busy || cooldown.active}
                  onClick={() => void requestAgain()}
                  className="btn-primary mt-3 w-full disabled:opacity-60"
                >
                  {busy ? <Loader2 size={17} className="animate-spin" /> : null}
                  {cooldown.active ? `Повторить можно через ${cooldown.left} с` : 'Отправить новую ссылку'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setStage('idle')
                navigate('/profile')
              }}
              className="mt-2 w-full rounded-xl py-2.5 text-[15px] font-semibold text-slate-500 transition hover:text-slate-800"
            >
              Перейти к входу
            </button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
