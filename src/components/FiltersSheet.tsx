import { useEffect, useMemo, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { DISTRICTS, SORT_OPTIONS, categoriesForTab } from '../lib/constants'
import type { FeedFilters, TabKey } from '../lib/types'
import { cn } from '../lib/utils'
import { METRO_STATIONS, METRO_WALK_OPTIONS, hasMetro } from '../data/metro'

interface FiltersSheetProps {
  open: boolean
  onClose: () => void
  tab: TabKey
  city: string
  filters: FeedFilters
  onApply: (filters: FeedFilters) => void
}

const ROOM_OPTIONS = [
  { value: 0, label: 'Студия' },
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4+' },
]

export function countActiveFilters(filters: FeedFilters, tab: TabKey): number {
  let count = 0
  if (filters.district.trim()) count += 1
  if (filters.metro) count += 1
  if (filters.metroWalk > 0) count += 1
  if (filters.freshOnly) count += 1
  if (filters.ownerOnly) count += 1
  if (filters.nearMetro) count += 1
  if (filters.rooms.length) count += 1
  if (filters.priceMin.trim()) count += 1
  if (filters.priceMax.trim()) count += 1
  if (tab !== 'home' && filters.category) count += 1
  if (tab === 'home' && filters.rent) count += 1
  if (filters.sort !== 'new') count += 1
  return count
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-3.5 py-2 text-[15px] font-medium transition active:scale-95',
        active
          ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
      )}
    >
      {children}
    </button>
  )
}

export function FiltersSheet({ open, onClose, tab, city, filters, onApply }: FiltersSheetProps) {
  const [draft, setDraft] = useState<FeedFilters>(filters)

  useEffect(() => {
    if (open) setDraft(filters)
  }, [open, filters])

  const categories = useMemo(() => categoriesForTab(tab), [tab])
  const districts = DISTRICTS[city] ?? []

  const toggleRoom = (value: number) => {
    setDraft((prev) => ({
      ...prev,
      rooms: prev.rooms.includes(value) ? prev.rooms.filter((room) => room !== value) : [...prev.rooms, value],
    }))
  }

  // Сброс применяем сразу: иначе закрытая без «Показать» шторка оставляла фильтры как были.
  const reset = () => {
    const cleared: FeedFilters = {
      ...filters,
      q: filters.q,
      district: '',
      rooms: [],
      roomsMin: 0,
      priceMin: '',
      priceMax: '',
      category: '',
      sort: 'new',
      metro: '',
      metroWalk: 0,
      freshOnly: false,
      ownerOnly: false,
      nearMetro: false,
    }
    setDraft(cleared)
    onApply(cleared)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Фильтры"
      subtitle="Подберите подходящие объявления"
      footer={
        <div className="flex gap-2.5">
          <button type="button" onClick={reset} className="btn-ghost px-4">
            <RotateCcw size={16} />
            Сбросить
          </button>
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              onApply(draft)
              onClose()
            }}
          >
            Показать объявления
          </button>
        </div>
      }
    >
      <div className="space-y-6 px-5 pb-6">
        {tab === 'home' && (
          <section>
            <h3 className="label">Район</h3>
            {districts.length ? (
              <div className="flex flex-wrap gap-2">
                {districts.map((district) => (
                  <Chip
                    key={district}
                    active={draft.district === district}
                    onClick={() => setDraft((prev) => ({ ...prev, district: prev.district === district ? '' : district }))}
                  >
                    {district}
                  </Chip>
                ))}
              </div>
            ) : (
              <input
                value={draft.district}
                onChange={(event) => setDraft((prev) => ({ ...prev, district: event.target.value }))}
                placeholder={city === 'Вся Беларусь' ? 'Например, Центральный' : 'Район'}
                className="field"
              />
            )}
          </section>
        )}

        {tab === 'home' && (
          <section>
            <h3 className="label">Комнат</h3>
            <div className="flex flex-wrap gap-2">
              {ROOM_OPTIONS.map((option) => (
                <Chip
                  key={option.value}
                  active={draft.rooms.includes(option.value)}
                  onClick={() => toggleRoom(option.value)}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </section>
        )}

        {tab !== 'home' && categories.length > 0 && (
          <section>
            <h3 className="label">Категория</h3>
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <Chip
                  key={category.value}
                  active={draft.category === category.value}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      category: prev.category === category.value ? '' : category.value,
                    }))
                  }
                >
                  <span className="mr-1">{category.emoji}</span>
                  {category.label}
                </Chip>
              ))}
            </div>
          </section>
        )}

        {tab !== 'deals' && (
          <section>
            <h3 className="label">Цена, BYN</h3>
            <div className="flex items-center gap-2">
              <input
                value={draft.priceMin}
                onChange={(event) => setDraft((prev) => ({ ...prev, priceMin: event.target.value.replace(/[^\d]/g, '') }))}
                inputMode="numeric"
                placeholder="от"
                className="field"
              />
              <span className="text-slate-300">-</span>
              <input
                value={draft.priceMax}
                onChange={(event) => setDraft((prev) => ({ ...prev, priceMax: event.target.value.replace(/[^\d]/g, '') }))}
                inputMode="numeric"
                placeholder="до"
                className="field"
              />
            </div>
          </section>
        )}

        {tab === 'home' && hasMetro(city) && (
          <section>
            <h3 className="label">Метро</h3>
            <div className="mb-2 flex flex-wrap gap-2">
              {METRO_WALK_OPTIONS.map((option) => (
                <Chip
                  key={option.value}
                  active={draft.metroWalk === option.value}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      metroWalk: prev.metroWalk === option.value ? 0 : option.value,
                    }))
                  }
                >
                  {option.label}
                </Chip>
              ))}
            </div>
            <div className="-mx-1 max-h-44 overflow-y-auto px-1">
              <div className="flex flex-wrap gap-2">
                {METRO_STATIONS.map((station) => (
                  <Chip
                    key={station}
                    active={draft.metro === station}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, metro: prev.metro === station ? '' : station }))
                    }
                  >
                    {station}
                  </Chip>
                ))}
              </div>
            </div>
          </section>
        )}

        <section>
          <h3 className="label">Быстрый выбор</h3>
          <div className="flex flex-wrap gap-2">
            <Chip
              active={draft.freshOnly}
              onClick={() => setDraft((prev) => ({ ...prev, freshOnly: !prev.freshOnly }))}
            >
              За сутки
            </Chip>
            {tab === 'home' && (
              <Chip
                active={draft.nearMetro}
                onClick={() => setDraft((prev) => ({ ...prev, nearMetro: !prev.nearMetro }))}
              >
                У метро
              </Chip>
            )}
            {tab === 'home' && (
              <Chip
                active={draft.ownerOnly}
                onClick={() => setDraft((prev) => ({ ...prev, ownerOnly: !prev.ownerOnly }))}
              >
                Собственник
              </Chip>
            )}
          </div>
        </section>

        <section>
          <h3 className="label">Сортировка</h3>
          <div className="grid grid-cols-2 gap-2">
            {SORT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, sort: option.value }))}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-left text-[14.5px] font-medium transition',
                  draft.sort === option.value
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-slate-200 bg-white text-slate-600',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>
      </div>
    </Sheet>
  )
}
