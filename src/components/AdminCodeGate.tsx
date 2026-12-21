import { useState } from 'react'
import { checkAdminCode, sendAdminCode } from '../lib/adminGuard'

/** Подтверждение входа в админку кодом из Телеграма прямо на странице объявления. */
export function AdminCodeGate({ onVerified }: { onVerified: () => void }) {
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [note, setNote] = useState<string | null>(null)

  const send = async () => {
    setBusy(true)
    setNote(null)
    try {
      await sendAdminCode()
      setSent(true)
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Не удалось отправить код')
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    setBusy(true)
    setNote(null)
    try {
      await checkAdminCode(code)
      onVerified()
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Код не подошёл')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 rounded-lg bg-white/80 px-2.5 py-2 ring-1 ring-amber-200">
      <p className="text-[13.5px] font-semibold text-amber-800">
        Вход в админку не подтверждён, поэтому закреп и поднятие не сохраняются.
      </p>
      {!sent ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void send()}
          className="mt-1.5 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[13.5px] font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'Отправляем…' : 'Отправить код в Телеграм'}
        </button>
      ) : (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            className="w-28 rounded-lg border border-amber-200 bg-white px-2 py-1.5 text-center text-[16px] font-bold tracking-[.2em] text-slate-800 outline-none"
          />
          <button
            type="button"
            disabled={busy || code.length !== 6}
            onClick={() => void submit()}
            className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-[13.5px] font-semibold text-white disabled:opacity-60"
          >
            {busy ? 'Проверяем…' : 'Подтвердить'}
          </button>
          <button type="button" disabled={busy} onClick={() => void send()} className="text-[13px] font-semibold text-amber-700 underline">
            Отправить ещё раз
          </button>
        </div>
      )}
      {note && <p className="mt-1 text-[13px] font-semibold text-rose-600">{note}</p>}
    </div>
  )
}
