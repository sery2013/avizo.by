import type { PriceRow, PriceUnit } from '../lib/types'
import { formatNumber } from '../lib/utils'

const UNIT_LABEL: Record<PriceUnit, string> = {
  m2: 'м²',
  job: 'работа',
  hour: 'час',
  visit: 'выезд',
  day: 'день',
  month: 'месяц',
  item: 'шт.',
}

export function priceText(row: PriceRow): { value: string; unit: string } {
  if (row.free) return { value: 'бесплатно', unit: '' }
  if (row.price === null) return { value: 'по запросу', unit: '' }
  return {
    value: `${row.from ? 'от ' : ''}${formatNumber(row.price)} BYN`,
    unit: `/ ${UNIT_LABEL[row.unit] ?? ''}`.trim(),
  }
}

export function PriceList({ rows, className = '' }: { rows: PriceRow[]; className?: string }) {
  if (!rows.length) return null
  return (
    <ul className={`divide-y divide-slate-100 ${className}`}>
      {rows.map((row, index) => {
        const price = priceText(row)
        return (
          <li key={`${row.title}-${index}`} className="flex items-baseline gap-3 py-2">
            <span className="min-w-0 flex-1 text-[15px] leading-snug text-slate-700">{row.title}</span>
            <span className="shrink-0 text-right">
              <span
                className={
                  row.free
                    ? 'text-[15px] font-bold text-emerald-600'
                    : row.price === null
                      ? 'text-[14.5px] font-semibold text-slate-400'
                      : 'text-[15.5px] font-bold text-slate-900'
                }
              >
                {price.value}
              </span>
              {price.unit && <span className="ml-1 text-[13px] text-slate-400">{price.unit}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
