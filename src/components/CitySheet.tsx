import { Check, ChevronDown, Globe2, MapPin, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Sheet } from './ui/Sheet'
import { ALL_CITIES, POPULAR_CITIES, REGIONS, cityLabel, regionOfCity } from '../lib/constants'
import { useCity } from '../hooks/useCity'
import { cn } from '../lib/utils'

export function CitySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { city, setCity } = useCity()
  const [query, setQuery] = useState('')
  const [openRegion, setOpenRegion] = useState<string | null>(() => regionOfCity(city)?.id ?? null)

  const search = query.trim().toLowerCase()

  const matches = useMemo(() => {
    if (!search) return []
    return REGIONS.flatMap((region) =>
      region.cities
        .filter((item) => item.toLowerCase().includes(search) || region.short.toLowerCase().includes(search))
        .map((item) => ({ city: item, region: region.short })),
    ).slice(0, 40)
  }, [search])

  const pick = (value: string) => {
    setCity(value)
    onClose()
  }

  const row = (value: string, hint?: string) => {
    const active = value === city
    return (
      <button
        key={`${hint}-${value}`}
        type="button"
        onClick={() => pick(value)}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[14px] transition',
          active ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700 hover:bg-slate-50',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <MapPin size={15} className={cn('shrink-0', active ? 'text-brand-600' : 'text-slate-300')} />
          <span className="truncate">{cityLabel(value)}</span>
          {hint && <span className="shrink-0 text-[11px] text-slate-400">{hint}</span>}
        </span>
        {active && <Check size={16} className="shrink-0 text-brand-600" />}
      </button>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Город"
      subtitle="Вся Беларусь или конкретный город - 6 областей, 349 городов и деревень"
    >
      <div className="px-5 pb-8">
        <div className="relative mb-3">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Найти город или область"
            className="field pl-10"
          />
        </div>

        {!search && (
          <>
            <button
              type="button"
              onClick={() => pick(ALL_CITIES)}
              className={cn(
                'mb-4 flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-[14px] transition',
                city === ALL_CITIES
                  ? 'bg-brand-50 font-semibold text-brand-700'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100',
              )}
            >
              <span className="flex items-center gap-2">
                <Globe2 size={16} className={city === ALL_CITIES ? 'text-brand-600' : 'text-slate-400'} />
                Вся Беларусь
              </span>
              {city === ALL_CITIES && <Check size={16} className="text-brand-600" />}
            </button>

            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Популярные</p>
            <div className="mb-4 flex flex-wrap gap-1.5">
              {POPULAR_CITIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => pick(item)}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-[12.5px] font-medium transition',
                    item === city
                      ? 'bg-brand-600 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50',
                  )}
                >
                  {cityLabel(item)}
                </button>
              ))}
            </div>
          </>
        )}

        {search ? (
          <div className="space-y-1">
            {matches.map((item) => row(item.city, item.region))}
            {!matches.length && <p className="py-8 text-center text-sm text-slate-400">Город не найден</p>}
          </div>
        ) : (
          <div className="space-y-1.5">
            {REGIONS.map((region) => {
              const expanded = openRegion === region.id
              const hasCurrent = region.cities.includes(city)
              return (
                <div key={region.id} className="overflow-hidden rounded-xl ring-1 ring-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setOpenRegion(expanded ? null : region.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-[13.5px] font-semibold transition',
                      expanded ? 'bg-brand-50/70 text-brand-700' : 'bg-white text-slate-700 hover:bg-slate-50',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      {region.label}
                      {hasCurrent && <Check size={14} className="text-brand-600" />}
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                      {region.cities.length}
                      <ChevronDown size={15} className={cn('transition-transform', expanded && 'rotate-180')} />
                    </span>
                  </button>
                  {expanded && (
                    <div className="grid grid-cols-2 gap-x-1 gap-y-0.5 border-t border-slate-100 p-1.5 sm:grid-cols-3">
                      {region.cities.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => pick(item)}
                          className={cn(
                            'truncate rounded-lg px-2.5 py-2 text-left text-[13px] transition',
                            item === city
                              ? 'bg-brand-50 font-semibold text-brand-700'
                              : 'text-slate-600 hover:bg-slate-50',
                          )}
                        >
                          {cityLabel(item)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Sheet>
  )
}
