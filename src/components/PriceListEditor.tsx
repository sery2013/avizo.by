import { Plus, Trash2 } from 'lucide-react'
import type { PriceRow, PriceUnit } from '../lib/types'
import { Select } from './Select'

const UNIT_OPTIONS: Array<{ value: PriceUnit; label: string }> = [
  { value: 'job', label: 'за работу' },
  { value: 'm2', label: 'за м²' },
  { value: 'hour', label: 'за час' },
  { value: 'visit', label: 'за выезд' },
  { value: 'day', label: 'за день' },
  { value: 'item', label: 'за штуку' },
]

export const PRICE_UNIT_LABEL: Record<PriceUnit, string> = {
  job: 'работа',
  m2: 'м²',
  hour: 'час',
  visit: 'выезд',
  day: 'день',
  month: 'месяц',
  item: 'шт.',
}

export const MAX_PRICE_ROWS = 10

export function emptyPriceRow(): PriceRow {
  return { title: '', price: null, unit: 'job', from: true, free: false }
}

export function PriceListEditor({
  value,
  onChange,
}: {
  value: PriceRow[]
  onChange: (rows: PriceRow[]) => void
}) {
  const update = (index: number, patch: Partial<PriceRow>) => {
    onChange(value.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)))
  }

  return (
    <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[15px] font-bold text-slate-800">Прайс-лист</p>
        <span className="text-[13px] text-slate-400">
          {value.length} из {MAX_PRICE_ROWS}
        </span>
      </div>
      <p className="mt-1 text-[13.5px] leading-snug text-slate-500">
        До 10 строк: работа и цена. Цену можно указать «от», точную или «бесплатно».
      </p>

      {value.map((row, index) => (
        <div key={index} className="mt-2.5 rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
          <div className="flex items-center gap-2">
            <input
              value={row.title}
              onChange={(event) => update(index, { title: event.target.value.slice(0, 80) })}
              placeholder="Ремонт под ключ"
              className="field flex-1"
            />
            <button
              type="button"
              onClick={() => onChange(value.filter((_, rowIndex) => rowIndex !== index))}
              aria-label="Удалить строку"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-500"
            >
              <Trash2 size={16} />
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <input
              value={row.free || row.price === null ? '' : String(row.price)}
              onChange={(event) => update(index, { price: Number(event.target.value.replace(/\D/g, '')) || null })}
              inputMode="numeric"
              disabled={row.free}
              placeholder={row.free ? 'бесплатно' : '120'}
              className="field w-[92px] shrink-0 disabled:bg-slate-100 disabled:text-slate-400"
            />
            <span className="shrink-0 text-[13.5px] text-slate-400">BYN</span>
            <div className="min-w-0 flex-1">
              <Select
                value={row.unit}
                onChange={(unit) => update(index, { unit: unit as PriceUnit })}
                options={UNIT_OPTIONS}
              />
            </div>
          </div>

          <div className="mt-2 flex flex-wrap gap-3">
            <label className="flex items-center gap-1.5 text-[13.5px] font-medium text-slate-600">
              <input
                type="checkbox"
                checked={row.from}
                disabled={row.free}
                onChange={(event) => update(index, { from: event.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
              цена «от»
            </label>
            <label className="flex items-center gap-1.5 text-[13.5px] font-medium text-slate-600">
              <input
                type="checkbox"
                checked={row.free}
                onChange={(event) =>
                  update(index, { free: event.target.checked, price: event.target.checked ? null : row.price })
                }
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              бесплатно
            </label>
          </div>
        </div>
      ))}

      {value.length < MAX_PRICE_ROWS && (
        <button
          type="button"
          onClick={() => onChange([...value, emptyPriceRow()])}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-[14.5px] font-semibold text-brand-700 ring-1 ring-brand-200 transition active:scale-[.99]"
        >
          <Plus size={15} />
          Добавить строку
        </button>
      )}
    </div>
  )
}
