import { Check, MapPin, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Sheet } from './ui/Sheet'
import { CITIES } from '../lib/constants'
import { useCity } from '../hooks/useCity'
import { cn } from '../lib/utils'

export function CitySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { city, setCity } = useCity()
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase()
    if (!value) return CITIES
    return CITIES.filter((item) => item.toLowerCase().includes(value))
  }, [query])

  return (
    <Sheet open={open} onClose={onClose} title="Город" subtitle="Показываем объявления выбранного города">
      <div className="px-5 pb-6">
        <div className="relative mb-4">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Найти город"
            className="field pl-10"
          />
        </div>
        <div className="space-y-1.5">
          {filtered.map((item) => {
            const active = item === city
            return (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setCity(item)
                  onClose()
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-left text-[14px] transition',
                  active ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700 hover:bg-slate-50',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <MapPin size={16} className={active ? 'text-brand-600' : 'text-slate-300'} />
                  {item}
                </span>
                {active && <Check size={17} className="text-brand-600" />}
              </button>
            )
          })}
          {!filtered.length && <p className="py-8 text-center text-sm text-slate-400">Город не найден</p>}
        </div>
      </div>
    </Sheet>
  )
}
