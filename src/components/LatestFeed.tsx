import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { fetchLatestEntries } from '../lib/queries'
import { listingPath } from '../lib/slug'
import type { FeedEntry } from '../lib/types'
import { useCity } from '../hooks/useCity'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { EntryRow } from './EntryRow'
import { FeedSections } from './FeedSections'
import { AdBanner } from './AdBanner'

/** Лента последних объявлений всех разделов: квартиры, дома, мастера, услуги, вакансии. */
export function LatestFeed() {
  const { city } = useCity()
  const navigate = useNavigate()
  const { settings } = useSiteSettings()
  const step = Math.min(Math.max(settings?.home_limit ?? 9, 3), 24)
  const inc = Math.max(step, 9)
  const take = Math.max(inc * 6, 60)
  const [entries, setEntries] = useState<FeedEntry[] | null>(null)
  const [visible, setVisible] = useState(step)

  useEffect(() => {
    setVisible(step)
  }, [step, city])

  useEffect(() => {
    let active = true
    setEntries(null)
    void fetchLatestEntries(city, take)
      .then((items) => {
        if (active) setEntries(items)
      })
      .catch(() => {
        if (active) setEntries([])
      })
    return () => {
      active = false
    }
  }, [city, take])

  const shown = useMemo(() => (entries ? entries.slice(0, visible) : []), [entries, visible])
  const rest = Math.max((entries?.length ?? 0) - shown.length, 0)

  return (
    <div className="mt-6 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:items-start lg:gap-6">
      <FeedSections />
      <div className="min-w-0">
        <h1 className="text-[23px] font-bold tracking-tight text-slate-900 lg:text-[27px]">Последние объявления</h1>
        <p className="mt-1 text-[14.5px] text-slate-500 lg:text-[15px]">
          Квартиры, дома, мастера, услуги и вакансии в одном потоке
        </p>

        <AdBanner slot="top" />

        {entries === null ? (
          <div className="mt-3 flex flex-col gap-2.5">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="h-[120px] animate-pulse rounded-2xl bg-slate-100/80" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="mt-3 rounded-2xl bg-white p-6 text-center text-[15px] font-semibold text-slate-500 ring-1 ring-slate-900/5">
            Пока нет объявлений
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2.5">
            {shown.map((entry, index) => (
              <EntryRow
                key={`${entry.kind}-${entry.item.id}`}
                entry={entry}
                index={index}
                onOpen={(item) => navigate(listingPath(item.kind, entry.item.id, entry.item.title))}
              />
            ))}
            {rest > 0 && (
              <button
                type="button"
                onClick={() => setVisible((value) => value + inc)}
                className="mt-1 flex items-center justify-center gap-1.5 rounded-2xl bg-white px-4 py-3 text-[15px] font-semibold text-brand-700 ring-1 ring-slate-900/5 transition hover:bg-brand-50/70"
              >
                Показать ещё {Math.min(rest, inc)}
                <ChevronDown size={16} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
