import { useState } from 'react'
import { Flag, Loader2, ShieldAlert } from 'lucide-react'
import type { ItemType, ReportReason } from '../lib/types'
import { errorMessage, submitReport } from '../lib/queries'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { cn } from '../lib/utils'

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'scam', label: 'Похоже на мошенничество' },
  { value: 'wrong_data', label: 'Неверные данные' },
  { value: 'spam', label: 'Спам или дубль' },
  { value: 'no_answer', label: 'Автор не отвечает' },
  { value: 'other', label: 'Другое' },
]

interface ReportPanelProps {
  itemType: ItemType
  itemId: string
  onAuthRequired: () => void
}

export function ReportPanel({ itemType, itemId, onAuthRequired }: ReportPanelProps) {
  const { user } = useAuth()
  const { show } = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  const start = () => {
    if (!user) {
      onAuthRequired()
      return
    }
    setOpen(true)
  }

  const send = async () => {
    if (!user || !reason) return
    setSending(true)
    try {
      await submitReport({ itemType, itemId, reason, comment, userId: user.id })
      setSent(true)
      setOpen(false)
      show('Жалоба отправлена. Модератор проверит объявление.', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mt-6 border-t border-slate-100 pt-4">
      {sent ? (
        <p className="text-[12.5px] text-slate-500">
          Спасибо, жалоба уже у модератора. Мы скроем объявление, если нарушение подтвердится.
        </p>
      ) : !open ? (
        <button
          type="button"
          onClick={start}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-400 transition hover:text-rose-500"
        >
          <Flag size={13} />
          Пожаловаться на объявление
        </button>
      ) : (
        <div className="rounded-2xl bg-slate-50 p-3.5">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
            <ShieldAlert size={15} className="text-rose-500" />
            Что не так с объявлением?
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {REASONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setReason(option.value)}
                className={cn(
                  'chip transition',
                  reason === option.value
                    ? 'bg-rose-500 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-900/5',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value.slice(0, 600))}
            rows={2}
            placeholder="Что случилось (необязательно)"
            className="field mt-2.5"
          />
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => void send()}
              disabled={!reason || sending}
              className="btn-primary flex-1 py-2.5 text-[13px]"
            >
              {sending ? <Loader2 size={15} className="animate-spin" /> : 'Отправить жалобу'}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="btn-soft px-4 py-2.5 text-[13px]">
              Отмена
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-slate-400">
            Жалоба видна только модератору. Автор объявления не узнает, кто её отправил.
          </p>
        </div>
      )}
    </div>
  )
}
