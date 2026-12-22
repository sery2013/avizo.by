import { useEffect, useState } from 'react'
import { TrendingDown } from 'lucide-react'
import { fetchDistrictAverage, fetchPriceHistory, type DistrictAverage, type PriceDrop } from '../lib/priceHistory'
import type { FeedEntry } from '../lib/types'
import { formatNumber, plural, priceOf } from '../lib/utils'

const CHART_WIDTH = 320
const CHART_HEIGHT = 84

function buildPath(points: { price: number }[], width = CHART_WIDTH, height = CHART_HEIGHT) {
  const prices = points.map((point) => point.price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const span = max - min || 1
  return points
    .map((point, index) => {
      const x = (index / Math.max(1, points.length - 1)) * width
      const y = height - ((point.price - min) / span) * (height - 14) - 7
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
}

const dayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })

function shortDate(iso: string) {
  return dayMonth.format(new Date(iso)).replace('.', '')
}

function PriceChart({ drop }: { drop: PriceDrop }) {
  const line = buildPath(drop.points)
  return (
    <div>
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="mx-auto block w-full max-w-[420px]"
        role="img"
        aria-label={`График цены: было ${formatNumber(drop.from)}, стало ${formatNumber(drop.to)} BYN`}
      >
        <defs>
          <linearGradient id="price-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={`${line} L${CHART_WIDTH} ${CHART_HEIGHT} L0 ${CHART_HEIGHT} Z`} fill="url(#price-fill)" />
        <path d={line} fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="flex justify-between text-[12.5px] text-slate-400">
        <span>{shortDate(drop.points[0].at)}</span>
        <span>сегодня</span>
      </div>
    </div>
  )
}

export function PriceHistoryBlock({ entry }: { entry: FeedEntry }) {
  const kind = entry.kind === 'apartment' || entry.kind === 'service' ? entry.kind : null
  const [drop, setDrop] = useState<PriceDrop | null>(null)
  const [district, setDistrict] = useState<DistrictAverage | null>(null)

  useEffect(() => {
    if (!kind) return
    let alive = true
    void fetchPriceHistory(kind, entry.item.id)
      .then((value) => {
        if (alive) setDrop(value)
      })
      .catch(() => undefined)
    if (entry.kind === 'apartment') {
      void fetchDistrictAverage(entry.item.city, entry.item.rooms)
        .then((value) => {
          if (alive) setDistrict(value)
        })
        .catch(() => undefined)
    }
    return () => {
      alive = false
    }
  }, [kind, entry])

  if (!kind) return null
  if (!drop && !district) return null

  const current = priceOf(entry)
  const cheaperPercent =
    district && current && district.average > 0
      ? Math.round(((district.average - Number(current)) / district.average) * 100)
      : null

  return (
    <div className="mt-3 space-y-2.5">
      {drop && (
        <div className="rounded-xl bg-emerald-50 px-3 py-2.5 ring-1 ring-emerald-100">
          <p className="flex items-center gap-1.5 text-[14.5px] font-bold text-emerald-800">
            <TrendingDown size={14} />
            Цена снижена на {formatNumber(drop.diff)} BYN
          </p>
          <p className="mt-0.5 text-[13.5px] text-emerald-700">
            Было {formatNumber(drop.from)} BYN, сейчас {formatNumber(drop.to)} BYN (-
            {Math.round((drop.diff / drop.from) * 100)}%)
          </p>
          <div className="mt-2">
            <PriceChart drop={drop} />
          </div>
        </div>
      )}

      {district && cheaperPercent !== null && Math.abs(cheaperPercent) >= 3 && Math.abs(cheaperPercent) <= 60 && (
        <div className="rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-900/5">
          <p className="text-[14.5px] font-semibold text-slate-800">
            {cheaperPercent > 0
              ? `На ${cheaperPercent}% дешевле типичной цены`
              : `На ${Math.abs(cheaperPercent)}% дороже типичной цены`}
          </p>
          <p className="mt-0.5 text-[13.5px] text-slate-500">
            Медианная цена похожих объявлений в городе - {formatNumber(district.average)} BYN (по{' '}
            {district.count} {plural(district.count, 'объявлению', 'объявлениям', 'объявлениям')})
          </p>
        </div>
      )}
    </div>
  )
}
