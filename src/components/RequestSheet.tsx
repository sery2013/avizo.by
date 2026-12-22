import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { Select } from './Select'
import { useAuth } from '../hooks/useAuth'
import { submitListingRequest } from '../lib/requests'
import type { ItemType, PriceRow } from '../lib/types'
import { cn } from '../lib/utils'

const WHEN_CHOICES = ['Сегодня', 'Завтра', 'На выходных', 'Выберу дату']
const OTHER_NEED = '__other'

export function RequestSheet({
  open,
  onClose,
  kind,
  listingId,
  listingTitle,
  ownerId,
  priceList = [],
}: {
  open: boolean
  onClose: () => void
  kind: ItemType
  listingId: string
  listingTitle: string
  ownerId: string
  priceList?: PriceRow[]
}) {
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [need, setNeed] = useState('')
  const [address, setAddress] = useState('')
  const [when, setWhen] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (!open) return
    setSent(false)
    setError(null)
    setName((current) => current || profile?.full_name || '')
    setPhone((current) => current || profile?.phone || '')
  }, [open, profile])

  const needOptions = priceList.map((row) => row.title).filter(Boolean)
  const reset = () => {
    setSent(false)
    setError(null)
    setNeed('')
    setAddress('')
    setWhen(null)
    setComment('')
  }

  const close = () => {
    onClose()
    window.setTimeout(reset, 250)
  }

  const submit = async () => {
    if (sending) return
    if (name.trim().length < 2) {
      setError('Укажите имя')
      return
    }
    if (phone.replace(/\D/g, '').length < 7) {
      setError('Укажите телефон, чтобы мастер мог связаться')
      return
    }
    setError(null)
    setSending(true)
    try {
      await submitListingRequest({
        kind,
        id: listingId,
        name: name.trim(),
        phone: phone.trim(),
        need: need && need !== OTHER_NEED ? need : null,
        address: address.trim(),
        when,
        comment: comment.trim(),
      })
      setSent(true)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Не удалось отправить заявку')
    } finally {
      setSending(false)
    }
  }

  const title = kind === 'apartment' ? 'Заявка на просмотр' : 'Заявка продавцу'
  const subtitle =
    kind === 'apartment'
      ? 'Продавец свяжется с вами и договорится о времени'
      : 'Мастер увидит заявку в чате и ответит'

  return (
    <Sheet open={open} onClose={close} title={sent ? undefined : title} subtitle={sent ? undefined : subtitle}>
      {sent ? (
        <div className="px-5 pb-6 pt-2 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={30} />
          </span>
          <p className="mt-3 text-[19px] font-extrabold text-slate-900">Заявка отправлена</p>
          <p className="mt-1.5 text-[15px] leading-snug text-slate-500">
            {user
              ? 'Продавец увидит её в чате и ответит. Переписка появится в разделе «Сообщения».'
              : 'Заявка у продавца. С вами свяжутся по указанному телефону.'}
          </p>
          <div className="mt-4 flex flex-col gap-2">
            {user && (
              <button
                type="button"
                onClick={() => {
                  close()
                  navigate(`/profile/messages/${kind}/${listingId}/${ownerId}`)
                }}
                className="btn-primary py-3"
              >
                Перейти в переписку
              </button>
            )}
            <button
              type="button"
              onClick={close}
              className="rounded-xl bg-white px-4 py-3 text-[15px] font-semibold text-slate-600 ring-1 ring-slate-200"
            >
              Закрыть
            </button>
          </div>
        </div>
      ) : (
        <div className="px-5 pb-5">
          <div>
            <label className="text-[12.5px] font-semibold text-slate-500">Ваше имя</label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Анна"
              maxLength={80}
              className="field mt-1 w-full"
            />
          </div>

          <div className="mt-3">
            <label className="text-[12.5px] font-semibold text-slate-500">Телефон</label>
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="tel"
              placeholder="+375 29 123-45-67"
              maxLength={40}
              className="field mt-1 w-full"
            />
            <p className="mt-1 text-[12.5px] text-slate-400">Номер увидит только автор объявления</p>
          </div>

          {needOptions.length > 0 && (
            <div className="mt-3">
              <label className="text-[12.5px] font-semibold text-slate-500">Что нужно</label>
              <div className="mt-1">
                <Select
                  value={need}
                  onChange={setNeed}
                  placeholder="Выберите из прайс-листа"
                  options={[...needOptions.map((option) => ({ value: option, label: option })), { value: OTHER_NEED, label: 'Другое, напишу в комментарии' }]}
                />
              </div>
            </div>
          )}

          <div className="mt-3">
            <label className="text-[12.5px] font-semibold text-slate-500">
              Адрес или район <span className="font-medium text-slate-400">необязательно</span>
            </label>
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Немига, ул. Немига 5"
              maxLength={160}
              className="field mt-1 w-full"
            />
          </div>

          <div className="mt-3">
            <label className="text-[12.5px] font-semibold text-slate-500">Когда удобно</label>
            <div className="mt-1 flex flex-wrap gap-2">
              {WHEN_CHOICES.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => setWhen(when === choice ? null : choice)}
                  className={cn(
                    'rounded-full px-3.5 py-2 text-[14px] font-semibold transition',
                    when === choice
                      ? 'bg-brand-600 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200',
                  )}
                >
                  {choice}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3">
            <label className="text-[12.5px] font-semibold text-slate-500">Комментарий</label>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Двухкомнатная, 60 м², нужен ремонт под ключ"
              className="field mt-1 w-full resize-none"
            />
          </div>

          {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[14px] text-rose-700">{error}</p>}

          <button
            type="button"
            onClick={() => void submit()}
            disabled={sending}
            className="btn-primary mt-4 w-full py-3 disabled:opacity-60"
          >
            {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={16} />}
            {sending ? 'Отправляем…' : 'Отправить заявку'}
          </button>
          <p className="mt-2 text-center text-[12.5px] leading-snug text-slate-400">
            «{listingTitle}» · заявка уйдёт автору объявления
          </p>
        </div>
      )}
    </Sheet>
  )
}
