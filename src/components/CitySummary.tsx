import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ALL_CITIES, REGIONS, cityIn, citySlug } from '../lib/constants'
import { CITY_GUIDES, RENT_TIPS } from '../data/cityGuides'
import { fetchCityStats, type CityStats } from '../lib/queries'
import { plural } from '../lib/utils'

interface Props {
  city: string
}

function buildIntro(stats: CityStats, city: string) {
  const where = cityIn(city)
  const flats = stats.flats
  const total = flats + stats.masters + stats.services + stats.jobs + stats.deals

  const parts: string[] = []
  if (flats) {
    const kinds: string[] = []
    if (stats.rentLong) kinds.push(`${stats.rentLong} на длительный срок`)
    if (stats.rentDaily) kinds.push(`${stats.rentDaily} посуточно`)
    if (stats.sale) kinds.push(`${stats.sale} на продажу`)
    parts.push(`${flats} ${plural(flats, 'квартира', 'квартиры', 'квартир')}${kinds.length ? ` (${kinds.join(', ')})` : ''}`)
  }
  if (stats.houses) parts.push(`${stats.houses} ${plural(stats.houses, 'дом', 'дома', 'домов')}`)
  if (stats.masters) parts.push(`${stats.masters} ${plural(stats.masters, 'мастер', 'мастера', 'мастеров')}`)
  if (stats.services) parts.push(`${stats.services} ${plural(stats.services, 'услуга', 'услуги', 'услуг')}`)
  if (stats.jobs) parts.push(`${stats.jobs} ${plural(stats.jobs, 'вакансия', 'вакансии', 'вакансий')}`)
  if (stats.deals) parts.push(`${stats.deals} ${plural(stats.deals, 'акция', 'акции', 'акций')}`)

  const lead = `В ${where} ${total} ${plural(total, 'активное объявление', 'активных объявления', 'активных объявлений')}`
  return parts.length ? `${lead}: ${parts.join(', ')}.` : `${lead}.`
}

function buildPrices(stats: CityStats) {
  const prices: string[] = []
  if (stats.minLongPrice) prices.push(`на длительный срок - от ${Math.round(stats.minLongPrice)} BYN в месяц`)
  if (stats.minDailyPrice) prices.push(`посуточно - от ${Math.round(stats.minDailyPrice)} BYN за ночь`)
  if (!prices.length) return ''
  return `Аренда ${prices.join(', ')}. Цены указаны владельцами и меняются вместе с объявлениями.`
}

function buildChips(stats: CityStats) {
  const chips: Array<[string, number]> = [
    ['Длительно', stats.rentLong],
    ['Посуточно', stats.rentDaily],
    ['Продажа', stats.sale],
    ['Дома', stats.houses],
    ['Мастера', stats.masters],
    ['Услуги', stats.services],
    ['Вакансии', stats.jobs],
    ['Акции', stats.deals],
  ]
  return chips.filter(([, value]) => value > 0)
}

function buildFaq(stats: CityStats, city: string): Array<[string, string]> {
  const where = cityIn(city)
  const rentAnswer = stats.minLongPrice
    ? `Долгосрочная аренда в ${where} начинается от ${Math.round(stats.minLongPrice)} BYN в месяц, посуточная - от ${Math.round(
        stats.minDailyPrice ?? 0,
      )} BYN за ночь. Точную цену и условия уточняйте у владельца по телефону из объявления.`
    : stats.rentDaily
      ? `Сейчас в ${where} есть только посуточные варианты. Объявления на длительный срок появляются регулярно, раздел обновляется автоматически.`
      : `Жилья в аренду в ${where} пока нет. Как только появятся объявления, они сразу окажутся на этой странице.`

  const jobsAnswer = stats.jobs
    ? `Да, сейчас в ${where} ${stats.jobs} ${plural(stats.jobs, 'вакансия', 'вакансии', 'вакансий')}. Зарплаты указаны в белорусских рублях, отклик - напрямую работодателю.`
    : `Вакансий в ${where} пока нет. Раздел обновляется каждый день, поэтому стоит заглянуть позже.`

  return [
    [`Сколько стоит снять квартиру в ${where}?`, rentAnswer],
    [`Есть ли в ${where} работа?`, jobsAnswer],
    [
      `Как разместить объявление в ${where}?`,
      `Бесплатно и без посредников: нажмите «Подать объявление», выберите город ${city} и заполните пару полей. Объявление появится на сайте сразу, а через несколько минут попадёт в поиск и в эту страницу.`,
    ],
  ]
}

export function CitySummary({ city }: Props) {
  const [rows, setRows] = useState<CityStats[] | null>(null)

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

  if (!rows || city === ALL_CITIES) return null
  const stats = rows.find((row) => row.city === city)
  if (!stats) return null
  const total = stats.flats + stats.masters + stats.services + stats.jobs + stats.deals
  if (total < 5) return null

  const region = REGIONS.find((row) => row.cities.includes(city))
  const nearby = (region?.cities ?? [])
    .filter((name) => name !== city)
    .map((name) => ({ name, stats: rows.find((row) => row.city === name) }))
    .filter((row) => row.stats && cityTotal(row.stats) >= 5)
    .map((row) => ({ ...row, total: cityTotal(row.stats!) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)

  const intro = buildIntro(stats, city)
  const prices = buildPrices(stats)
  const faq = buildFaq(stats, city)
  const chips = buildChips(stats)
  const guide = CITY_GUIDES[city]

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-[17px] font-bold text-slate-900">Объявления в {cityIn(city)}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{intro}</p>
      {prices && <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{prices}</p>}

      {chips.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {chips.map(([label, value]) => (
            <li
              key={label}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[13.5px] font-semibold text-brand-700"
            >
              {label}
              <span className="font-extrabold">{value}</span>
            </li>
          ))}
        </ul>
      )}

      {guide?.map((paragraph) => (
        <p key={paragraph.slice(0, 24)} className="mt-2 text-[15px] leading-relaxed text-slate-600">
          {paragraph}
        </p>
      ))}

      {guide && (
        <>
          <h3 className="mt-4 text-[15px] font-semibold uppercase tracking-wide text-slate-400">
            Как снять без посредников
          </h3>
          <ul className="mt-2 space-y-1.5">
            {RENT_TIPS.map((tip) => (
              <li key={tip.slice(0, 24)} className="flex gap-2 text-[15px] leading-relaxed text-slate-600">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                {tip}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-4 text-[15px] font-semibold uppercase tracking-wide text-slate-400">Частые вопросы</h3>
      <div className="mt-2 divide-y divide-slate-100">
        {faq.map(([question, answer]) => (
          <details key={question} className="group py-2">
            <summary className="cursor-pointer list-none text-[15px] font-medium text-slate-800 transition hover:text-brand-600">
              {question}
            </summary>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate-500">{answer}</p>
          </details>
        ))}
      </div>

      {nearby.length > 0 && (
        <>
          <h3 className="mt-4 text-[15px] font-semibold uppercase tracking-wide text-slate-400">Города рядом</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {nearby.map((row) => (
              <li key={row.name}>
                <Link
                  to={`/city/${citySlug(row.name)}/`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[14.5px] font-semibold text-slate-700 transition hover:border-brand-300 hover:text-brand-700"
                >
                  {row.name}
                  <span className="text-[13px] font-extrabold text-brand-600">{row.total}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function cityTotal(stats: CityStats) {
  return stats.flats + stats.masters + stats.services + stats.jobs + stats.deals
}
