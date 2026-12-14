import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, Check, Loader2, Send, ShieldCheck } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { cn } from '../lib/utils'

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

export function DemoVerifySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(1)
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(true)
  const [sending, setSending] = useState(false)
  const [code, setCode] = useState(['', '', '', ''])
  const [left, setLeft] = useState(45)
  const inputs = useRef<Array<HTMLInputElement | null>>([])

  const digits = phone.replace(/\D/g, '').replace(/^375/, '')
  const phoneReady = digits.length === 9

  useEffect(() => {
    if (!open) return
    setStep(1)
    setPhone('')
    setCode(['', '', '', ''])
    setLeft(45)
  }, [open])

  useEffect(() => {
    if (step !== 2 || left <= 0) return
    const timer = window.setTimeout(() => setLeft((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [step, left])

  const sendCode = () => {
    setSending(true)
    window.setTimeout(() => {
      setSending(false)
      setStep(2)
      setLeft(45)
      inputs.current[0]?.focus()
    }, 700)
  }

  const setDigit = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1)
    const next = [...code]
    next[index] = digit
    setCode(next)
    if (digit && index < 3) inputs.current[index + 1]?.focus()
    if (next.every((item) => item !== '')) {
      window.setTimeout(() => setStep(3), 400)
    }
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
                <span
                  className={cn(
                    'text-[11.5px] font-medium',
                    active ? 'text-slate-800' : 'text-slate-400',
                  )}
                >
                  {label}
                </span>
                {index < STEPS.length - 1 && <span className="h-px flex-1 bg-slate-200" />}
              </div>
            )
          })}
        </div>

        {step === 1 && (
          <div className="mt-5">
            <label className="text-[12.5px] font-semibold text-slate-700" htmlFor="demo-phone">
              Номер телефона
            </label>
            <input
              id="demo-phone"
              value={phone}
              onChange={(event) => setPhone(formatPhone(event.target.value))}
              inputMode="tel"
              placeholder="+375 (29) 123-45-67"
              className="mt-1.5 w-full rounded-xl bg-slate-50 px-3.5 py-3 text-[15px] font-medium text-slate-900 ring-1 ring-slate-200 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-brand-400"
            />
            <p className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-slate-500">
              <Send size={13} className="mt-0.5 shrink-0 text-brand-500" />
              Код придёт в Telegram от бота @avizo_by_login_bot. Номер видят только модераторы, в объявлениях он
              скрыт.
            </p>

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

            <button
              type="button"
              onClick={sendCode}
              disabled={!phoneReady || !consent || sending}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-[14px] font-semibold text-white shadow-sm transition active:scale-[.99] disabled:opacity-50"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              Получить код в Telegram
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-400">
              Демо: код не отправляется, любые 4 цифры подойдут
            </p>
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
            <button
              type="button"
              onClick={() => setLeft(45)}
              disabled={left > 0}
              className="mt-4 w-full text-center text-[12px] font-medium text-brand-700 disabled:text-slate-400"
            >
              {left > 0 ? `Отправить ещё раз через 0:${String(left).padStart(2, '0')}` : 'Отправить код ещё раз'}
            </button>
            <a
              href="https://t.me/avizo_by_login_bot"
              target="_blank"
              rel="noreferrer"
              className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-4 py-2.5 text-[12.5px] font-semibold text-brand-700 ring-1 ring-brand-100"
            >
              <Send size={14} />
              Открыть Telegram
            </a>
          </div>
        )}

        {step === 3 && (
          <div className="mt-6 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-500 ring-1 ring-emerald-200">
              <ShieldCheck size={30} />
            </div>
            <h3 className="mt-3 text-[17px] font-bold text-slate-900">Номер подтверждён</h3>
            <p className="mt-1 text-[12.5px] text-slate-500">{formatPhone(digits)}</p>
            <div className="mt-4 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
              <p className="text-[11.5px] text-slate-500">Так выглядит ваш профиль для покупателей</p>
              <div className="mt-2 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-emerald-700">
                <BadgeCheck size={16} className="text-emerald-500" />
                Номер подтверждён
              </div>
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
