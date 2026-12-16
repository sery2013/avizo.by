import { useState } from 'react'
import { ChevronDown, ShieldCheck } from 'lucide-react'
import { cn } from '../lib/utils'

// Один список для всех разделов: квартиры, мастера, услуги, вакансии.
const RULES = [
  'Не переводите деньги заранее: предоплата, «бронь», «залог за просмотр» - самый частый обман.',
  'Смотрите объект, товар или результат работы лично, не решайте только по фото и переписке.',
  'Встречайтесь днём в людном месте, по возможности берите с собой знакомого.',
  'Не отправляйте фото паспорта, коды из СМС и данные карты. Никому не диктуйте код из сообщения.',
  'Проверяйте документы: паспорт владельца, техпаспорт на квартиру, договор аренды или подряда.',
  'Цену и объём работ фиксируйте до начала, лучше в переписке на сайте - потом проще доказать.',
  'За трудоустройство и обучение платить не нужно, оригинал паспорта отдавать нельзя.',
  'Если что-то смущает, нажмите «Пожаловаться» под объявлением - мы проверим и снимем его.',
]

export function SafetyTips({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const rules = open ? RULES : RULES.slice(0, 3)

  return (
    <section className={cn('mt-5 rounded-xl bg-white px-3.5 py-3 ring-1 ring-slate-200', className)}>
      <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-slate-400">
        <ShieldCheck size={13} />
        Безопасная сделка
      </p>
      <ol className="mt-2 space-y-1.5">
        {rules.map((rule, index) => (
          <li key={rule} className="flex gap-2 text-[12px] leading-relaxed text-slate-600">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-600">
              {index + 1}
            </span>
            <span>{rule}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="mt-2 flex items-center gap-1 text-[12px] font-semibold text-brand-600 transition hover:text-brand-700"
      >
        {open ? 'Свернуть' : `Показать все ${RULES.length} правил`}
        <ChevronDown size={13} className={cn('transition', open && 'rotate-180')} />
      </button>
    </section>
  )
}
