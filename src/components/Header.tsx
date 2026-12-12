import { ChevronDown, MapPin } from 'lucide-react'
import { useCity } from '../hooks/useCity'

export function Header({ onOpenCity }: { onOpenCity: () => void }) {
  const { city } = useCity()

  return (
    <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="relative grid h-10 w-10 place-items-center rounded-[14px] bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M3 17.5 8.5 10l4 4.5L16 10l5 7.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="5.5" r="2.2" fill="currentColor" stroke="none" />
          </svg>
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-50" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[16px] font-extrabold leading-none tracking-tight text-slate-900">
            CityPulse <span className="text-brand-600">BY</span>
          </div>
          <div className="mt-1 truncate text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400">
            городской сервис
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenCity}
        className="flex max-w-[190px] shrink-0 items-center gap-1.5 rounded-full bg-white py-2 pl-2.5 pr-2 text-[12.5px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-900/5 transition active:scale-[.98]"
      >
        <MapPin size={14} className="shrink-0 text-brand-600" />
        <span className="whitespace-nowrap">{city}</span>
        <ChevronDown size={14} className="shrink-0 text-slate-400" />
      </button>
    </div>
  )
}
