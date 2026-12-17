import { useState } from 'react'
import { KeyRound, Loader2, Lock, Mail } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { authErrorMessage, useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'

/** Экран после перехода по ссылке из письма: задать новый пароль. */
export function PasswordRecoverySheet() {
  const { passwordRecovery, recoveryLinkBroken, updatePassword, sendPasswordReset, clearPasswordRecovery } = useAuth()
  const { show } = useToast()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  if (!passwordRecovery && !recoveryLinkBroken) return null

  const save = async () => {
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
      await updatePassword(password)
      show('Пароль изменён. Вход по новому паролю уже работает', 'success')
      setPassword('')
      setRepeat('')
    } catch (saveError) {
      setError(authErrorMessage(saveError))
    } finally {
      setBusy(false)
    }
  }

  const requestAgain = async () => {
    setError(null)
    if (!email.trim() || !email.includes('@')) {
      setError('Укажите корректный email')
      return
    }
    setBusy(true)
    try {
      await sendPasswordReset(email)
      setSent(true)
    } catch (sendError) {
      setError(authErrorMessage(sendError))
    } finally {
      setBusy(false)
    }
  }

  const expired = recoveryLinkBroken && !passwordRecovery

  return (
    <Sheet
      open
      onClose={clearPasswordRecovery}
      title={expired ? 'Ссылка не подошла' : 'Новый пароль'}
      subtitle={expired ? 'Она устарела или уже использована' : 'Придумайте пароль и запомните его'}
    >
      <div className="px-5 pb-7">
        {expired ? (
          <div>
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600">
              <Mail size={22} />
            </div>
            {sent ? (
              <p className="mt-3 text-[12.5px] leading-relaxed text-slate-600">
                Новая ссылка отправлена на <span className="font-semibold text-slate-900">{email.trim()}</span>.
                Откройте письмо и перейдите по ссылке.
              </p>
            ) : (
              <>
                <p className="mt-3 text-[12.5px] leading-relaxed text-slate-600">
                  Ссылка из письма действует ограниченное время и работает один раз. Запросите новую:
                  впишите почту, на которую зарегистрирован аккаунт.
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
                {error && (
                  <p className="mt-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-600">{error}</p>
                )}
                <button type="button" disabled={busy} onClick={() => void requestAgain()} className="btn-primary mt-3 w-full">
                  {busy ? <Loader2 size={17} className="animate-spin" /> : null}
                  Отправить новую ссылку
                </button>
              </>
            )}
          </div>
        ) : (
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
                <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-medium text-rose-600">{error}</p>
              )}
              <button type="button" disabled={busy} onClick={() => void save()} className="btn-primary w-full">
                {busy ? <Loader2 size={17} className="animate-spin" /> : null}
                Сохранить пароль
              </button>
              <button
                type="button"
                onClick={clearPasswordRecovery}
                className="w-full rounded-xl py-2.5 text-[13px] font-semibold text-slate-500 transition hover:text-slate-800"
              >
                Не сейчас
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  )
}
