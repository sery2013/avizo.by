import { useEffect, useState, type ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Instagram, Mail, MapPin, Megaphone, Phone, Send } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { POPULAR_CITIES, REGIONS, citySlug } from '../lib/constants'
import { fetchCityCounts, type CityCount } from '../lib/queries'
import { splitBrand } from '../lib/seo'

const NAV = [
  { to: '/', label: 'Главная' },
  { to: '/apartments', label: 'Квартиры' },
  { to: '/sale', label: 'Продажа квартир' },
  { to: '/long-term', label: 'Аренда квартир' },
  { to: '/daily', label: 'Квартиры на сутки' },
  { to: '/houses', label: 'Дома' },
  { to: '/houses/sale', label: 'Продажа домов' },
  { to: '/houses/long-term', label: 'Аренда домов' },
  { to: '/houses/daily', label: 'Дома на сутки' },
  { to: '/masters', label: 'Мастера' },
  { to: '/services', label: 'Услуги' },
  { to: '/services/vacancies', label: 'Вакансии' },
  { to: '/deals', label: 'Акции' },
]

const APK_FILE = `${import.meta.env.BASE_URL}downloads/avizo-by-v1.3.apk`
const APK_SIZE = '13,2 МБ'

function AndroidMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6.6 8.6h10.8v8.2a1.4 1.4 0 0 1-1.4 1.4h-.7v2.3a1.2 1.2 0 0 1-2.4 0v-2.3h-1.8v2.3a1.2 1.2 0 0 1-2.4 0v-2.3h-.7a1.4 1.4 0 0 1-1.4-1.4V8.6Zm-2.2 0a1.2 1.2 0 0 1 1.2 1.2v5a1.2 1.2 0 0 1-2.4 0v-5a1.2 1.2 0 0 1 1.2-1.2Zm15.2 0a1.2 1.2 0 0 1 1.2 1.2v5a1.2 1.2 0 0 1-2.4 0v-5a1.2 1.2 0 0 1 1.2-1.2ZM7.9 4.1l-.8-1.4a.3.3 0 0 1 .5-.3l.8 1.5a6.3 6.3 0 0 1 5.2 0l.8-1.5a.3.3 0 0 1 .5.3l-.8 1.4a5.6 5.6 0 0 1 1.5 3.5H6.4a5.6 5.6 0 0 1 1.5-3.5ZM9.4 5.5a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4Zm5.2 0a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4Z" />
    </svg>
  )
}

function HuaweiMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[0, 45, 90, 135].map((angle) => (
        <ellipse key={angle} cx="12" cy="12" rx="2.5" ry="10.2" transform={`rotate(${angle} 12 12)`} />
      ))}
    </svg>
  )
}

const CITY_MIN = 5
const CITY_VISIBLE = 24

function VkIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="4.6 7.7 15.4 9.8" className={className} fill="currentColor" aria-hidden="true">
      <path d="M13.16 17.3c-5.1 0-8.28-3.55-8.4-9.44h2.6c.08 4.33 2.06 6.17 3.55 6.54V7.86h2.45v3.77c1.45-.16 2.96-1.86 3.47-3.77h2.44a7.06 7.06 0 0 1-3.2 4.55 7.3 7.3 0 0 1 3.75 4.9h-2.68a4.72 4.72 0 0 0-3.78-3.2v3.2h-.2z" />
    </svg>
  )
}

function CityPill({ city, total }: { city: string; total?: number }) {
  const slug = citySlug(city)
  if (!slug) return null
  return (
    <Link
      to={`/city/${slug}/`}
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-[14px] text-slate-600 transition hover:border-brand-400 hover:text-brand-600"
    >
      {city}
      {total ? (
        <span className="rounded-full bg-brand-50 px-1.5 text-[12px] font-semibold text-brand-600">{total}</span>
      ) : null}
    </Link>
  )
}

/** Города с объявлениями: 24 крупных сразу, остальные по кнопке. Список считается из базы. */
function CityLinks() {
  const [rows, setRows] = useState<CityCount[] | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let active = true
    fetchCityCounts()
      .then((value) => {
        if (active) setRows(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const live = (rows ?? [])
    .filter((row) => row.total >= CITY_MIN && citySlug(row.city))
    .sort((a, b) => b.total - a.total)
  const visible = live.slice(0, CITY_VISIBLE)
  const rest = live.slice(CITY_VISIBLE)

  if (!rows) {
    return (
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {POPULAR_CITIES.map((city) => (
          <li key={city}>
            <CityPill city={city} />
          </li>
        ))}
      </ul>
    )
  }

  if (!live.length) return null

  return (
    <div className="mt-2">
      <ul className="flex flex-wrap gap-1.5">
        {visible.map((row) => (
          <li key={row.city}>
            <CityPill city={row.city} total={row.total} />
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="mt-2 text-[14px] font-semibold text-brand-600 transition hover:text-brand-700"
          >
            {open ? 'Свернуть' : `Ещё ${rest.length} ${plural(rest.length, 'город', 'города', 'городов')}`}
          </button>
          <Link to="/cities/" className="mt-2 block text-[14px] font-semibold text-brand-600 transition hover:text-brand-700">
            Все города Беларуси
          </Link>
          {open && (
            <div className="mt-2 space-y-2">
              {REGIONS.map((region) => {
                const cities = rest.filter((row) => region.cities.includes(row.city))
                if (!cities.length) return null
                return (
                  <div key={region.id}>
                    <p className="text-[12.5px] uppercase tracking-wide text-slate-400">
                      {region.label.replace(/^г\.\s*/, '')}
                    </p>
                    <ul className="mt-1 flex flex-wrap gap-1.5">
                      {cities.map((row) => (
                        <li key={row.city}>
                          <CityPill city={row.city} total={row.total} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function plural(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export function SiteFooter() {
  const { settings } = useSiteSettings()
  const { user } = useAuth()
  const nav = [...NAV, { to: '/profile', label: user ? 'Профиль' : 'Войти' }]
  const phone = settings?.phone?.trim()
  const email = settings?.email?.trim()
  const telegram = settings?.telegram?.trim()
  const channel = settings?.telegram_channel?.trim()
  const vkGroup = settings?.vk_group?.trim()
  const instagram = settings?.instagram?.trim()
  const address = settings?.address?.trim()
  const hours = settings?.working_hours?.trim()
  const about = settings?.about?.trim()
  const tagline = settings?.brand_tagline?.trim() || 'городской сервис Беларуси'
  const brand = splitBrand(settings?.site_name?.trim() || 'Avizo BY')
  const note = settings?.footer_note?.trim()

  const contacts = [
    phone && { icon: Phone, label: phone, href: `tel:${phone.replace(/[^\d+]/g, '')}` },
    email && { icon: Mail, label: email, href: `mailto:${email}` },
    telegram && {
      icon: Send,
      prefix: 'Поддержка:',
      label: telegram.startsWith('@') ? telegram : `@${telegram}`,
      href: `https://t.me/${telegram.replace(/^@/, '')}`,
    },
    channel && {
      icon: Megaphone,
      prefix: 'Канал:',
      label: channel.startsWith('@') ? channel : `@${channel}`,
      href: `https://t.me/${channel.replace(/^@/, '').replace(/^https?:\/\/t\.me\//i, '')}`,
    },
    vkGroup && {
      icon: VkIcon,
      iconSize: 16,
      prefix: 'Группа:',
      label: vkGroup.replace(/^https?:\/\//i, '').replace(/\/+$/, ''),
      href: /^https?:\/\//i.test(vkGroup) ? vkGroup : `https://${vkGroup.replace(/^\/+/, '')}`,
    },
    instagram && {
      icon: Instagram,
      label: instagram.startsWith('@') ? instagram : `@${instagram}`,
      href: `https://instagram.com/${instagram.replace(/^@/, '')}`,
    },
    address && { icon: MapPin, label: address, href: null },
    hours && { icon: Clock, label: hours, href: null },
  ].filter(Boolean) as {
    icon: ComponentType<{ size?: number; className?: string }>
    iconSize?: number
    label: string
    href: string | null
    prefix?: string
  }[]

  return (
    <footer className="mt-10 border-t border-slate-200/80 bg-white/70 px-4 pb-28 pt-8 lg:px-6 lg:pb-8">
      <div
        className={
          contacts.length
            ? 'mx-auto grid w-full max-w-[1170px] gap-7 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr]'
            : 'mx-auto grid w-full max-w-[1170px] gap-7 sm:grid-cols-2'
        }
      >
        <div>
          <div className="flex items-center gap-2.5">
            <span className="logo-mark relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M3 17.5 8.5 10l4 4.5L16 10l5 7.5" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="12" cy="5.5" r="2.2" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <div>
              <p className="text-[19px] font-extrabold leading-none tracking-tight text-slate-900">
                <span className="logo-word">{brand.lead}</span>
                {brand.accent ? <span className="text-brand-600"> {brand.accent}</span> : null}
              </p>
              <p className="mt-1 text-[12.5px] font-medium uppercase tracking-[0.14em] text-slate-400">{tagline}</p>
            </div>
          </div>
          <p className="mt-3 max-w-[42ch] text-[14.5px] leading-relaxed text-slate-500">
            {about ||
              'Жильё, мастера, услуги и акции в городах Беларуси. Публикация объявлений - бесплатно, без комиссии за просмотры.'}
          </p>
        </div>

        <div>
          <p className="text-[13px] font-semibold uppercase tracking-wide text-slate-400">Разделы</p>
          <ul className="mt-2.5 grid grid-cols-2 gap-y-1.5 text-[15px] text-slate-600 sm:grid-cols-1">
            {nav.map((item) => (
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
            <p className="text-[13px] font-semibold uppercase tracking-wide text-slate-400">Контакты</p>
            <ul className="mt-2.5 space-y-1.5 text-[15px] text-slate-600">
              {contacts.map(({ icon: Icon, iconSize, label, href, prefix }) => (
                <li key={label} className="flex items-center gap-2">
                  <Icon size={iconSize ?? 14} className="shrink-0 text-brand-600" />
                  <span className="min-w-0">
                    {prefix ? <span className="mr-1 text-slate-500">{prefix}</span> : null}
                    {href ? (
                      <a href={href} className="font-medium transition hover:text-brand-600" target="_blank" rel="noreferrer">
                        {label}
                      </a>
                    ) : (
                      label
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mx-auto mt-7 w-full max-w-[1170px] border-t border-slate-100 pt-4">
        <p className="text-[13px] font-semibold uppercase tracking-wide text-slate-400">Города</p>
        <CityLinks />
      </div>

      <div className="mx-auto mt-10 w-full max-w-[1170px] sm:mt-12">
        <p className="text-[13px] font-semibold uppercase tracking-wide text-slate-400">Приложение</p>
        <div className="mt-2.5 flex flex-wrap gap-2.5">
          <a
            href={APK_FILE}
            download="avizo-by-v1.3.apk"
            className="flex items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5 ring-1 ring-slate-200 transition hover:ring-brand-400"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f8ee] text-[#12924f]">
              <AndroidMark />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-semibold uppercase tracking-wide text-slate-400">Android</span>
              <span className="block text-[15px] font-semibold leading-tight text-slate-800">Скачать APK</span>
              <span className="block text-[12.5px] leading-tight text-slate-400">{APK_SIZE}</span>
            </span>
          </a>

          <a
            href={APK_FILE}
            download="avizo-by-v1.3.apk"
            className="flex items-center gap-3 rounded-2xl bg-white px-3.5 py-2.5 ring-1 ring-slate-200 transition hover:ring-brand-400"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fdeceb] text-[#cf0a2c]">
              <HuaweiMark />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-semibold uppercase tracking-wide text-slate-400">Huawei</span>
              <span className="block text-[15px] font-semibold leading-tight text-slate-800">Скачать APK</span>
              <span className="block text-[12.5px] leading-tight text-slate-400">{APK_SIZE}</span>
            </span>
          </a>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
          Приложение работает на Android и Huawei.
          <span className="block">После скачивания разрешите установку из неизвестных источников.</span>
        </p>
      </div>

      <div
        className={`mx-auto mt-5 grid w-full max-w-[1170px] gap-1.5 border-t border-slate-100 pt-4 text-[13.5px] text-slate-400 sm:gap-7 ${
          contacts.length ? 'sm:grid-cols-[1.4fr_1fr_1.2fr]' : 'sm:grid-cols-2'
        }`}
      >
        <div
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${
            contacts.length ? 'sm:col-span-2' : ''
          }`}
        >
          <p>© {new Date().getFullYear()} Avizo BY</p>
          <Link to="/privacy/" className="transition hover:text-brand-600">
            Политика конфиденциальности
          </Link>
          <Link to="/terms/" className="transition hover:text-brand-600">
            Пользовательское соглашение
          </Link>
        </div>
        <p className="leading-relaxed">
          {note || 'Объявления публикуют пользователи. Мы не берём комиссию за просмотры.'}
        </p>
      </div>
    </footer>
  )
}
