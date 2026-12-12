import { Star } from 'lucide-react'
import { cn } from '../../lib/utils'

interface RatingStarsProps {
  value: number
  size?: number
  className?: string
  showValue?: boolean
  count?: number
}

export function RatingStars({ value, size = 13, className, showValue, count }: RatingStarsProps) {
  const rounded = Math.round(value * 10) / 10
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="relative inline-flex" style={{ height: size }}>
        <span className="flex text-slate-200">
          {Array.from({ length: 5 }).map((_, index) => (
            <Star key={index} size={size} fill="currentColor" strokeWidth={0} />
          ))}
        </span>
        <span
          className="absolute inset-0 flex overflow-hidden text-amber-400"
          style={{ width: `${Math.max(0, Math.min(100, (value / 5) * 100))}%` }}
        >
          {Array.from({ length: 5 }).map((_, index) => (
            <Star key={index} size={size} fill="currentColor" strokeWidth={0} className="shrink-0" />
          ))}
        </span>
      </span>
      {showValue && (
        <span className="text-[12px] font-semibold text-slate-700">
          {value > 0 ? rounded.toFixed(1) : 'Нет оценок'}
        </span>
      )}
      {typeof count === 'number' && (
        <span className="text-[11.5px] text-slate-400">
          ({count})
        </span>
      )}
    </span>
  )
}

interface StarPickerProps {
  value: number
  onChange: (value: number) => void
  size?: number
}

export function StarPicker({ value, onChange, size = 30 }: StarPickerProps) {
  return (
    <div className="flex items-center gap-1.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          aria-label={`Оценка ${star}`}
          onClick={() => onChange(star)}
          className="transition active:scale-90"
        >
          <Star
            size={size}
            className={star <= value ? 'text-amber-400' : 'text-slate-300'}
            fill={star <= value ? 'currentColor' : 'none'}
            strokeWidth={1.6}
          />
        </button>
      ))}
    </div>
  )
}
