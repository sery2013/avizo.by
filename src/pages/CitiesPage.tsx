import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { REGIONS, cityLabel, citySlug } from '../lib/constants'
import { fetchCityStats, type CityStats } from '../lib/queries'
import { useSeo } from '../lib/seo'

export function CitiesPage() {
  const [rows, setRows] = useState<CityStats[]>([])

  useSeo({
    title: 'Города Беларуси - квартиры, мастера, услуги | Avizo BY',
    description:
      'Города Беларуси: квартиры от собственников, мастера, услуги и вакансии. Выберите город и смотрите объявления с ценами и контактами.',
    path: '/cities',
  })

  useEffect(() => {
    let active = true
    fetchCityStats()
      .then((value) => {
        if (active) setRows(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const totals = new Map(rows.map((row) => [row.city, row]))

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-4">
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-slate-900">Города Беларуси</h1>
      <p className="mt-2 text-[15.5px] leading-relaxed text-slate-600">
        Квартиры от собственников, мастера, бытовые услуги и вакансии. Выберите город, чтобы увидеть актуальные
        объявления с ценами и контактами.
      </p>

      <div className="mt-6 space-y-6">
        {REGIONS.map((region) => {
          const cities = region.cities
            .map((city) => ({ city, stats: totals.get(city), slug: citySlug(city) }))
            .filter((row) => row.stats && row.slug && total(row.stats) >= MIN_LISTINGS)
            .sort((a, b) => total(b.stats!) - total(a.stats!))
          if (!cities.length) return null
          return (
            <section key={region.id}>
              <h2 className="text-[15px] font-semibold uppercase tracking-wide text-slate-400">{region.label}</h2>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {cities.map(({ city, stats, slug }) => (
                  <li key={city}>
                    <Link
                      to={`/city/${slug}/`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[14.5px] font-semibold text-slate-700 transition hover:border-brand-300 hover:text-brand-700"
                    >
                      <MapPin size={12} className="text-slate-400" />
                      {cityLabel(city)}
                      <span className="text-[13px] font-extrabold text-brand-600">{total(stats!)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}

const MIN_LISTINGS = 5

function total(stats: CityStats) {
  return stats.flats + stats.masters + stats.services + stats.jobs + stats.deals
}
