import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, Check, Loader2, Send, ShieldCheck } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { cn } from '../lib/utils'
import { confirmPhoneCode, fetchVerifyStatus, requestPhoneCode } from '../lib/phoneVerification'

function formatPhone(digits: string): string {
  const d = digits.replace(/\D/g, '').replace(/^375/, '').slice(0, 9)
  const code = d.slice(0, 2)
  const a = d.slice(2, 5)
  const b = d.slice(5, 7)
  const c = d.slice(7, 9)
  let out = '+375'
  if (code) out += ` (${code}${code.length === 2 ? ')' : ''}`
  if (a) out += ` ${a}`
  if (b) out += `-${b}`
  if (c) out += `-${c}`
  return out
}

const STEPS = ['Номер', 'Код', 'Готово']

interface Props {
  open: boolean
  onClose: () => void
  onVerified?: () => void
}

export function PhoneVerifySheet({ open, onClose, onVerified }: Props) {
  const [step, setStep] = useState(1)
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deepLink, setDeepLink] = useState('')
  const [waitNote, setWaitNote] = useState('')
  const [verifiedPhone, setVerifiedPhone] = useState('')
  const [code, setCode] = useState(['', '', '', ''])
  const [left, setLeft] = useState(45)
  const inputs = useRef<Array<HTMLInputElement | null>>([])

  const digits = phone.replace(/\D/g, '').replace(/^375/, '')
  const phoneReady = digits.length === 9
  const telegramTarget = (() => {
    const match = deepLink.match(/^https:\/\/t\.me\/([^?]+)(?:\?start=(.+))?$/)
    if (!match) return null
    const bot = match[1]
    const token = match[2] ?? ''
    return { bot, token, app: `tg://resolve?domain=${bot}${token ? `&start=${token}` : ''}` }
  })()

  useEffect(() => {
    if (!open) return
    setStep(1)
    setPhone('')
    setCode(['', '', '', ''])
    setLeft(45)
    setError('')
    setDeepLink('')
    setBusy(false)
    void fetchVerifyStatus()
      .then((status) => {
        if (status.phone_verified && status.phone) {
          setVerifiedPhone(status.phone)
          setStep(3)
        }
      })
      .catch(() => undefined)
  }, [open])

  useEffect(() => {
    if (step !== 2 || left <= 0) return
    const timer = window.setTimeout(() => setLeft((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [step, left])

  useEffect(() => {
    if (!deepLink) return
    let active = true
    const started = Date.now()
    let lastSend = 0
    let timer = 0

    const tick = async () => {
      if (!active) return
      if (Date.now() - started > 5 * 60_000) return
      try {
        const status = await fetchVerifyStatus()
        if (status.telegram_linked && Date.now() - lastSend > 20_000) {
          lastSend = Date.now()
          const result = await requestPhoneCode(formatPhone(digits))
          if (!active) return
          if (result.sent) {
            setDeepLink('')
            setWaitNote('')
            setStep(2)
            setLeft(45)
            inputs.current[0]?.focus()
            return
          }
          setWaitNote('Бот не смог отправить код. Проверьте, что нажали «Старт» в боте.')
        }
      } catch (issue) {
        if (active) setWaitNote(issue instanceof Error ? issue.message : 'Не удалось отправить код')
      }
      timer = window.setTimeout(tick, 3000)
    }

    timer = window.setTimeout(tick, 2000)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [deepLink, digits])

  const submitPhone = async () => {
    setError('')
    setBusy(true)
    try {
      const result = await requestPhoneCode(formatPhone(digits))
      if (result.need_telegram && result.deep_link) {
        setDeepLink(result.deep_link)
        return
      }
      setStep(2)
      setLeft(45)
      inputs.current[0]?.focus()
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Не удалось отправить код')
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async (value: string) => {
    setError('')
    setBusy(true)
    try {
      const result = await confirmPhoneCode(formatPhone(digits), value)
      setVerifiedPhone(result.phone)
      setStep(3)
      onVerified?.()
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Код не подошёл')
      setCode(['', '', '', ''])
      inputs.current[0]?.focus()
    } finally {
      setBusy(false)
    }
  }

  const setDigit = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...code]
    next[index] = digit
    setCode(next)
    if (digit && index < 3) inputs.current[index + 1]?.focus()
    const filled = next.join('')
    if (filled.length === 4) void submitCode(filled)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Подтверждение номера" subtitle="Через Telegram">
      <div className="px-5 pb-6">
        <div className="flex items-center gap-2">
          {STEPS.map((label, index) => {
            const number = index + 1
            const done = step > number
            const active = step === number
            return (
              <div key={label} className="flex flex-1 items-center gap-2">
                <span
                  className={cn(
                    'grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold',
                    done && 'bg-emerald-500 text-white',
                    active && 'bg-brand-600 text-white',
                    !done && !active && 'bg-slate-100 text-slate-400',
                  )}
                >
                  {done ? <Check size={13} strokeWidth={3} /> : number}
                </span>
                <span className={cn('text-[11.5px] font-medium', active ? 'text-slate-800' : 'text-slate-400')}>
                  {label}
                </span>
                {index < STEPS.length - 1 && <span className="h-px flex-1 bg-slate-200" />}
              </div>
            )
          })}
        </div>

        {step === 1 && deepLink && (
          <div className="mt-5 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Send size={24} />
            </div>
            <h3 className="mt-3 text-[16px] font-bold text-slate-900">Откройте Telegram</h3>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">
              Нажмите «Старт» в боте, чтобы мы могли прислать код. Это нужно один раз.
            </p>
            <a
              href={telegramTarget?.app ?? deepLink}
              className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-[14px] font-semibold text-white"
            >
              <Send size={16} />
              Открыть Telegram
            </a>
            <a
              href={deepLink}
              target="_blank"
              rel="noreferrer"
              className="mt-2 block text-center text-[12px] font-medium text-brand-600"
            >
              Не открылось? Открыть ссылку в браузере
            </a>
            {telegramTarget && (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500 ring-1 ring-slate-200">
                Если Telegram не открывается, найдите в нём бота{' '}
                <span className="font-semibold text-slate-700">@{telegramTarget.bot}</span> и отправьте сообщение{' '}
                <span className="font-mono text-slate-700">/start {telegramTarget.token}</span>
              </p>
            )}
            <p className="mt-3 flex items-center justify-center gap-2 text-[11.5px] text-slate-400">
              <Loader2 size={13} className="animate-spin" />
              Ждём подтверждения, код придёт автоматически
            </p>
            {waitNote && <p className="mt-2 text-[11.5px] font-medium text-rose-600">{waitNote}</p>}
            <button
              type="button"
              onClick={() => setDeepLink('')}
              className="mt-3 text-[12px] font-medium text-slate-500"
            >
              Назад
            </button>
          </div>
        )}

        {step === 1 && !deepLink && (
          <div className="mt-5">
            <p className="rounded-xl bg-brand-50 px-3 py-2 text-[11.5px] leading-relaxed text-brand-900 ring-1 ring-brand-100">
              Введите номер → код придёт в Telegram → введите 4 цифры. Без SMS и звонков.
            </p>

            <label className="mt-4 block text-[12.5px] font-semibold text-slate-700" htmlFor="verify-phone">
              Номер телефона
            </label>
            <input
              id="verify-phone"
              value={phone}
              onChange={(event) => setPhone(formatPhone(event.target.value))}
              inputMode="tel"
              placeholder="+375 (29) 123-45-67"
              className="mt-1.5 w-full rounded-xl bg-slate-50 px-3.5 py-3 text-[15px] font-medium text-slate-900 ring-1 ring-slate-200 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-brand-400"
            />

            <label className="mt-4 flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand-600"
              />
              <span className="text-[11.5px] leading-relaxed text-slate-600">
                Согласен на обработку номера для подтверждения и защиты от спама
              </span>
            </label>

            {error && <p className="mt-3 text-[12px] font-medium text-rose-600">{error}</p>}

            <button
              type="button"
              onClick={() => void submitPhone()}
              disabled={!phoneReady || !consent || busy}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-[14px] font-semibold text-white shadow-sm transition active:scale-[.99] disabled:opacity-50"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Получить код в Telegram
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="mt-5">
            <div className="rounded-xl bg-brand-50 p-3 text-[12px] leading-relaxed text-brand-900 ring-1 ring-brand-100">
              Откройте Telegram. Бот <b>@avizo_by_login_bot</b> прислал код для номера {formatPhone(digits)}.
            </div>
            <div className="mt-4 flex justify-center gap-2.5">
              {code.map((value, index) => (
                <input
                  key={index}
                  ref={(node) => {
                    inputs.current[index] = node
                  }}
                  value={value}
                  onChange={(event) => setDigit(index, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Backspace' && !code[index] && index > 0) {
                      inputs.current[index - 1]?.focus()
                    }
                  }}
                  inputMode="numeric"
                  maxLength={1}
                  className="h-14 w-12 rounded-xl bg-slate-50 text-center text-[22px] font-bold text-slate-900 ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-brand-400"
                />
              ))}
            </div>
            {error && <p className="mt-3 text-center text-[12px] font-medium text-rose-600">{error}</p>}
            <button
              type="button"
              onClick={() => {
                setLeft(45)
                void submitPhone()
              }}
              disabled={left > 0 || busy}
              className="mt-4 w-full text-center text-[12px] font-medium text-brand-700 disabled:text-slate-400"
            >
              {left > 0 ? `Отправить ещё раз через 0:${String(left).padStart(2, '0')}` : 'Отправить код ещё раз'}
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="mt-6 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-500 ring-1 ring-emerald-200">
              <ShieldCheck size={30} />
            </div>
            <h3 className="mt-3 text-[17px] font-bold text-slate-900">Номер подтверждён</h3>
            <p className="mt-1 text-[12.5px] text-slate-500">{verifiedPhone || formatPhone(digits)}</p>
            <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 py-2.5 text-[13px] font-semibold text-emerald-700 ring-1 ring-slate-200">
              <BadgeCheck size={16} className="text-emerald-500" />
              Значок виден в профиле и объявлениях
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-xl bg-slate-900 px-4 py-3 text-[14px] font-semibold text-white"
            >
              Готово
            </button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
