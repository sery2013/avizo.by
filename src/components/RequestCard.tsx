import { ClipboardList, Phone, Reply } from 'lucide-react'
import { REQUEST_STATUS_LABEL, type ListingRequest, type RequestStatus } from '../lib/requests'
import { cn } from '../lib/utils'

function formatDate(value: string): string {
  return new Date(value).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2 text-[14.5px] leading-snug">
      <span className="w-[110px] shrink-0 text-[13.5px] text-slate-400">{label}</span>
      <span className="min-w-0 flex-1 break-words text-slate-800">{children}</span>
    </div>
  )
}

export function RequestCard({
  request,
  isOwner,
  onReply,
  onStatus,
}: {
  request: ListingRequest
  isOwner: boolean
  onReply?: () => void
  onStatus?: (status: RequestStatus) => void
}) {
  const tel = `tel:${request.phone.replace(/[^\d+]/g, '')}`
  return (
    <div className="w-full max-w-[420px] overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-slate-900/10">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
        <ClipboardList size={14} className="shrink-0 text-brand-600" />
        <span className="text-[12.5px] font-bold uppercase tracking-wide text-slate-600">Заявка</span>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[11.5px] font-bold',
            request.status === 'new'
              ? 'bg-amber-100 text-amber-700'
              : request.status === 'replied'
                ? 'bg-brand-50 text-brand-700'
                : 'bg-slate-100 text-slate-500',
          )}
        >
          {REQUEST_STATUS_LABEL[request.status]}
        </span>
        <span className="ml-auto shrink-0 text-[12px] text-slate-400">{formatDate(request.created_at)}</span>
      </div>

      <div className="space-y-1.5 px-3.5 py-3">
        <Row label="Имя">{request.name}</Row>
        <Row label="Телефон">
          <a href={tel} className="inline-flex items-center gap-1.5 font-bold text-brand-700">
            <Phone size={12} />
            {request.phone}
          </a>
        </Row>
        {request.need && <Row label="Что нужно">{request.need}</Row>}
        {request.address && <Row label="Адрес">{request.address}</Row>}
        {request.when_text && <Row label="Когда">{request.when_text}</Row>}
        {request.comment && <Row label="Комментарий">{request.comment}</Row>}
      </div>

      {isOwner && (onReply || onStatus) && (
        <div className="flex gap-2 border-t border-slate-100 px-3.5 py-2.5">
          {onReply && (
            <button
              type="button"
              onClick={onReply}
              className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-[13.5px] font-semibold text-white transition active:scale-[.98]"
            >
              <Reply size={13} />
              Ответить
            </button>
          )}
          {onStatus && request.status !== 'replied' && (
            <button
              type="button"
              onClick={() => onStatus('replied')}
              className="rounded-lg bg-white px-3 py-1.5 text-[13.5px] font-semibold text-slate-600 ring-1 ring-slate-200 transition active:scale-[.98]"
            >
              В работу
            </button>
          )}
          {onStatus && request.status !== 'closed' && (
            <button
              type="button"
              onClick={() => onStatus('closed')}
              className="rounded-lg bg-white px-3 py-1.5 text-[13.5px] font-semibold text-slate-500 ring-1 ring-slate-200 transition active:scale-[.98]"
            >
              Закрыть
            </button>
          )}
        </div>
      )}
    </div>
  )
}
