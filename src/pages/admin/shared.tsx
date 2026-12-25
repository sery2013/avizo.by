import {
  BarChart3,
  Bell,
  CalendarClock,
  Building2,
  Flag,
  Megaphone,
  KeyRound,
  PanelBottom,
  Plug,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  type LucideIcon, Wrench, FileText, Mail } from 'lucide-react'
import { type ListingKind } from '../../lib/queries'
import { cn } from '../../lib/utils'
import type { FeedEntry, SiteSettings } from '../../lib/types'


export type AdminTab =
  | 'docs'
  | 'maintenance'
  | 'ads'
  | 'content'
  | 'stats'
  | 'reports'
  | 'moderation'
  | 'expiry'
  | 'ai'
  | 'notify'
  | 'parser'
  | 'footer'
  | 'integrations'
  | 'mail'
  | 'auth'

export function kindOf(entry: FeedEntry): ListingKind {
  if (entry.kind === 'apartment') return 'apartment'
  if (entry.kind === 'deal') return 'deal'
  return entry.item.section === 'repair' ? 'repair' : 'service'
}

export const TAB_LABELS: Record<string, string> = {
  all: 'все вкладки',
  home: 'Квартиры',
  masters: 'Мастера',
  services: 'Услуги',
  deals: 'Акции',
}

export function typeLabel(entry: FeedEntry): string {
  if (entry.kind === 'apartment') return 'Квартира'
  if (entry.kind === 'service') return entry.item.section === 'repair' ? 'Мастер' : 'Услуга'
  return 'Акция'
}

export const ADMIN_TAB_GROUPS: {
  title: string
  short: string
  items: { key: AdminTab; label: string; icon: LucideIcon }[]
}[] = [
  {
    title: 'Объявления',
    short: 'Объявления',
    items: [
      { key: 'content', label: 'Контент', icon: Building2 },
      { key: 'moderation', label: 'Проверка', icon: ShieldAlert },
      { key: 'expiry', label: 'Проверка', icon: CalendarClock },
      { key: 'reports', label: 'Жалобы', icon: Flag },
      { key: 'ads', label: 'Реклама', icon: Megaphone },
    ],
  },
  {
    title: 'Аналитика и автоматизация',
    short: 'Аналитика',
    items: [
      { key: 'stats', label: 'Статистика', icon: BarChart3 },
      { key: 'parser', label: 'Парсер', icon: RefreshCw },
      { key: 'ai', label: 'ИИ', icon: Sparkles },
      { key: 'notify', label: 'Уведомления', icon: Bell },
    ],
  },
  {
    title: 'Настройки сайта',
    short: 'Настройки',
    items: [
      { key: 'docs', label: 'Документы', icon: FileText },
      { key: 'maintenance', label: 'Техработы', icon: Wrench },
      { key: 'footer', label: 'Футер', icon: PanelBottom },
      { key: 'integrations', label: 'Интеграции', icon: Plug },
      { key: 'mail', label: 'Почта', icon: Mail },
      { key: 'auth', label: 'Входы', icon: KeyRound },
    ],
  },
]

export function MiniStat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="card px-3 py-2.5">
      <span className="flex items-center gap-1 text-[12.5px] font-medium text-slate-400">
        {icon}
        {label}
      </span>
      <p className="mt-1 text-[20px] font-extrabold leading-none text-slate-900">{value}</p>
    </div>
  )
}

export function BigStat({
  label,
  value,
  icon,
  tone,
}: {
  label: string
  value: number
  icon: React.ReactNode
  tone: string
}) {
  return (
    <div className="card p-3.5">
      <span className={cn('grid h-8 w-8 place-items-center rounded-lg', tone)}>{icon}</span>
      <p className="mt-2 text-[24px] font-extrabold leading-none tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-[13px] text-slate-500">{label}</p>
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  hint: string
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 p-4">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition',
          checked ? 'bg-brand-600' : 'bg-slate-200',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
            checked ? 'left-[22px]' : 'left-0.5',
          )}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-[14.5px] font-semibold text-slate-800">{label}</span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-400">{hint}</span>
      </span>
    </label>
  )
}

export function Pager({ page, total, onChange }: { page: number; total: number; onChange: (next: number) => void }) {
  if (total <= 1) return null
  const numbers = Array.from({ length: total }, (_, index) => index + 1).filter(
    (number) => number === 1 || number === total || Math.abs(number - page) <= 1,
  )
  return (
    <div className="mt-3 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page === 1}
        className="btn-soft px-3.5 py-2 text-[14.5px] disabled:opacity-40"
      >
        Назад
      </button>
      <div className="flex items-center gap-1">
        {numbers.map((number, index) => (
          <span key={number} className="flex items-center gap-1">
            {index > 0 && number - numbers[index - 1] > 1 && <span className="px-0.5 text-[14px] text-slate-400">…</span>}
            <button
              type="button"
              onClick={() => onChange(number)}
              className={cn(
                'h-8 min-w-8 rounded-lg px-2 text-[14.5px] font-semibold',
                number === page ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200',
              )}
            >
              {number}
            </button>
          </span>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page === total}
        className="btn-soft px-3.5 py-2 text-[14.5px] disabled:opacity-40"
      >
        Дальше
      </button>
    </div>
  )
}

export const CONTENT_PAGE_SIZE = 15

export const EMPTY_SETTINGS: SiteSettings = {
  id: 'main',
  brand_tagline: '',
  site_name: '',
  seo_title: '',
  seo_description: '',
  about: '',
  phone: '',
  email: '',
  telegram: '',
  telegram_channel: '',
  instagram: '',
  address: '',
  working_hours: '',
  footer_note: '',
  privacy_body: '',
  privacy_updated_at: null,
  metrika_id: '',
  telegram_bot: '',
  turnstile_site_key: '',
  google_client_id: '',
  yandex_client_id: '',
  home_limit: 9,
  notify_sound_enabled: true,
  notify_popup_enabled: true,
  updated_at: '',
}
