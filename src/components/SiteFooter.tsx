import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Instagram, Mail, MapPin, Phone, Send } from 'lucide-react'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { fetchListingCounts, type ListingCounts } from '../lib/queries'
import { plural } from '../lib/utils'

const NAV = [
  { to: '/', label: 'Главная' },
  { to: '/apartments', label: 'Квартиры' },
  { to: '/masters', label: 'Мастера' },
  { to: '/services', label: 'Услуги' },
  { to: '/deals', label: 'Акции' },
  { to: '/profile', label: 'Профиль' },
]

const COUNT_LINKS = [
  { key: 'apartments', to: '/apartments', label: 'Квартиры' },
  { key: 'masters', to: '/masters', label: 'Мастера' },
  { key: 'services', to: '/services', label: 'Услуги' },
  { key: 'deals', to: '/deals', label: 'Акции' },
] as const

export function SiteFooter() {
  const { settings } = useSiteSettings()
  const [counts, setCounts] = useState<ListingCounts | null>(null)

  useEffect(() => {
    let active = true
    void fetchListingCounts()
      .then((value) => {
        if (active) setCounts(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])
  const phone = settings?.phone?.trim()
  const email = settings?.email?.trim()
  const telegram = settings?.telegram?.trim()
  const instagram = settings?.instagram?.trim()
  const address = settings?.address?.trim()
  const hours = settings?.working_hours?.trim()
  const about = settings?.about?.trim()
  const tagline = settings?.brand_tagline?.trim() || 'городской сервис Беларуси'
  const note = settings?.footer_note?.trim()

  const contacts = [
    phone && { icon: Phone, label: phone, href: `tel:${phone.replace(/[^\d+]/g, '')}` },
    email && { icon: Mail, label: email, href: `mailto:${email}` },
    telegram && {
      icon: Send,
      label: telegram.startsWith('@') ? telegram : `@${telegram}`,
      href: `https://t.me/${telegram.replace(/^@/, '')}`,
    },
    instagram && {
      icon: Instagram,
      label: instagram.startsWith('@') ? instagram : `@${instagram}`,
      href: `https://instagram.com/${instagram.replace(/^@/, '')}`,
    },
    address && { icon: MapPin, label: address, href: null },
    hours && { icon: Clock, label: hours, href: null },
  ].filter(Boolean) as { icon: typeof Phone; label: string; href: string | null }[]

  return (
    <footer className="mt-10 border-t border-slate-200/80 bg-white/70 px-4 pb-28 pt-8 lg:px-6 lg:pb-8">
      <div
        className={
          contacts.length
            ? 'mx-auto grid w-full max-w-[1120px] gap-7 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr]'
            : 'mx-auto grid w-full max-w-[1120px] gap-7 sm:grid-cols-2'
        }
      >
        <div>
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M3 17.5 8.5 10l4 4.5L16 10l5 7.5" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="12" cy="5.5" r="2.2" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <div>
              <p className="text-[15px] font-extrabold leading-none tracking-tight text-slate-900">
                CityPulse <span className="text-brand-600">BY</span>
              </p>
              <p className="mt-1 text-[10.5px] font-medium uppercase tracking-[0.14em] text-slate-400">{tagline}</p>
            </div>
          </div>
          <p className="mt-3 max-w-[42ch] text-[12.5px] leading-relaxed text-slate-500">
            {about ||
              'Жильё, мастера, услуги и акции в городах Беларуси. Публикация объявлений — бесплатно, без комиссии за просмотры.'}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Разделы</p>
          <ul className="mt-2.5 grid grid-cols-2 gap-y-1.5 text-[13px] text-slate-600 sm:grid-cols-1">
            {NAV.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="transition hover:text-brand-600">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {contacts.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Контакты</p>
            <ul className="mt-2.5 space-y-1.5 text-[13px] text-slate-600">
              {contacts.map(({ icon: Icon, label, href }) => (
                <li key={label} className="flex items-start gap-2">
                  <Icon size={14} className="mt-0.5 shrink-0 text-brand-600" />
                  {href ? (
                    <a href={href} className="transition hover:text-brand-600" target="_blank" rel="noreferrer">
                      {label}
                    </a>
                  ) : (
                    <span>{label}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mx-auto mt-7 flex w-full max-w-[1120px] flex-col gap-3 border-t border-slate-100 pt-4 text-[11.5px] text-slate-400 sm:flex-row sm:items-end sm:justify-between">
        <p>© {new Date().getFullYear()} CityPulse BY</p>
        <div className="sm:text-right">
          {counts && (
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-slate-500 sm:justify-end">
              <span className="font-semibold text-slate-700">
                {counts.total} {plural(counts.total, 'объявление', 'объявления', 'объявлений')}
              </span>
              {COUNT_LINKS.map((link) => (
                <Link key={link.key} to={link.to} className="transition hover:text-brand-600">
                  {link.label} <span className="font-semibold text-slate-700">{counts[link.key]}</span>
                </Link>
              ))}
            </p>
          )}
          <p className="mt-1 sm:text-right">
            {note || 'Объявления публикуют пользователи. Мы не берём комиссию за просмотры.'}
          </p>
        </div>
      </div>
    </footer>
  )
}
