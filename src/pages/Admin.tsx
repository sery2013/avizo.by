import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bell,
  CalendarRange,
  Building2,
  CalendarClock,
  Eye,
  EyeOff,
  Flag,
  ImagePlus,
  Loader2,
  Megaphone,
  MousePointerClick,
  PanelBottom,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { clearSiteSettingsCache } from '../hooks/useSiteSettings'
import { playChime } from '../lib/notify'
import { AI_MODELS } from '../lib/types'
import { DEFAULT_PRIVACY_POLICY } from '../lib/legal'
import type { AiSettings, IntegrationSettings, Report, SiteSettings } from '../lib/types'
import { Sheet } from '../components/ui/Sheet'
import { StatsSkeleton, RowSkeleton } from '../components/ui/Skeleton'
import { ALL_CITIES, REGIONS } from '../lib/constants'
import {
  bumpListing,
  createAd,
  deleteAd,
  deleteListing,
  errorMessage,
  fetchAdminStats,
  fetchAdsAdmin,
  fetchAnalytics,
  fetchAiSettings,
  fetchAllContent,
  fetchModerationQueue,
  fetchReports,
  setModerationStatus,
  type ModerationItem,
  saveAiSettings,
  updateReport,
  fetchProfiles,
  fetchSiteSettings,
  fetchIntegrationSettings,
  saveIntegrationSettings,
  saveSiteSettings,
  sendTelegramTest,
  promoteListing,
  setListingActive,
  toggleAd,
  uploadListingImage,
  type AdminStats,
  type AnalyticsPoint,
  type AnalyticsSummary,
  type ListingKind,
} from '../lib/queries'
import type { Ad, FeedEntry, Profile, TabKey } from '../lib/types'
import { cn, formatDateShort, initials, plural } from '../lib/utils'

type AdminTab =
  | 'ads'
  | 'content'
  | 'stats'
  | 'reports'
  | 'moderation'
  | 'ai'
  | 'notify'
  | 'parser'
  | 'footer'
  | 'integrations'

function kindOf(entry: FeedEntry): ListingKind {
  if (entry.kind === 'apartment') return 'apartment'
  if (entry.kind === 'deal') return 'deal'
  return entry.item.section === 'repair' ? 'repair' : 'service'
}

const TAB_LABELS: Record<string, string> = {
  all: 'все вкладки',
  home: 'Квартиры',
  masters: 'Мастера',
  services: 'Услуги',
  deals: 'Акции',
}

function typeLabel(entry: FeedEntry): string {
  if (entry.kind === 'apartment') return 'Квартира'
  if (entry.kind === 'service') return entry.item.section === 'repair' ? 'Мастер' : 'Услуга'
  return 'Акция'
}

const ADMIN_TAB_GROUPS: { title: string; items: { key: AdminTab; label: string; icon: LucideIcon }[] }[] = [
  {
    title: 'Объявления',
    items: [
      { key: 'content', label: 'Контент', icon: Building2 },
      { key: 'moderation', label: 'Проверка', icon: ShieldAlert },
      { key: 'reports', label: 'Жалобы', icon: Flag },
      { key: 'ads', label: 'Реклама', icon: Megaphone },
    ],
  },
  {
    title: 'Аналитика и автоматизация',
    items: [
      { key: 'stats', label: 'Статистика', icon: BarChart3 },
      { key: 'parser', label: 'Парсер', icon: RefreshCw },
      { key: 'ai', label: 'ИИ', icon: Sparkles },
      { key: 'notify', label: 'Уведомления', icon: Bell },
    ],
  },
  {
    title: 'Настройки сайта',
    items: [
      { key: 'footer', label: 'Футер и документы', icon: PanelBottom },
      { key: 'integrations', label: 'Интеграции', icon: Plug },
    ],
  },
]

export function AdminPage() {
  const navigate = useNavigate()
  const { user, isAdmin, loading } = useAuth()
  const [tab, setTab] = useState<AdminTab>('ads')

  if (loading) {
    return (
      <div className="grid place-items-center py-24 text-slate-400">
        <Loader2 size={24} className="animate-spin" />
      </div>
    )
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 py-14 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-rose-50 text-rose-500">
          <ShieldAlert size={28} />
        </div>
        <h1 className="mt-4 text-[18px] font-bold text-slate-900">Доступ только для администратора</h1>
        <p className="mx-auto mt-1.5 max-w-[300px] text-[13px] leading-relaxed text-slate-500">
          Войдите под аккаунтом администратора. Флаг <code className="rounded bg-slate-100 px-1">is_admin</code> выдаётся
          в таблице profiles.
        </p>
        <button type="button" onClick={() => navigate('/profile')} className="btn-primary mx-auto mt-5 px-5">
          Перейти в профиль
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pt-3 lg:px-6">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          aria-label="Назад"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <h1 className="text-[18px] font-extrabold leading-tight tracking-tight text-slate-900">Админ-панель</h1>
          <p className="text-[11.5px] text-slate-500">Avizo BY · управление сервисом</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[10.5px] font-semibold text-white">
          <ShieldCheck size={12} />
          admin
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {ADMIN_TAB_GROUPS.map((group) => (
          <div
            key={group.title}
            title={group.title}
            className="flex flex-wrap items-center gap-0.5 rounded-xl border border-slate-200 bg-white/70 p-0.5"
          >
            {group.items.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-current={tab === key ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[12px] font-semibold transition sm:px-2.5',
                  tab === key
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="mt-3.5 pb-2">
        {tab === 'ads' && <AdsAdmin />}
        {tab === 'content' && <ContentAdmin />}
        {tab === 'stats' && <StatsAdmin />}
        {tab === 'reports' && <ReportsAdmin />}
        {tab === 'moderation' && <ModerationAdmin />}
        {tab === 'ai' && <AiSettingsAdmin />}
        {tab === 'notify' && <NotificationsAdmin />}
        {tab === 'parser' && <ParserAdmin />}
        {tab === 'footer' && <SettingsAdmin />}
        {tab === 'integrations' && <IntegrationsAdmin />}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Интеграции: Telegram-канал и Яндекс.Метрика
// ---------------------------------------------------------------------------

const EMPTY_INTEGRATION: IntegrationSettings = {
  id: 'main',
  telegram_bot_token: '',
  telegram_post_token: '',
  telegram_channel: '',
  telegram_posting: false,
  updated_at: '',
}

function IntegrationsAdmin() {
  const { show } = useToast()
  const [telegram, setTelegram] = useState<IntegrationSettings>(EMPTY_INTEGRATION)
  const [metrika, setMetrika] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingTelegram, setSavingTelegram] = useState(false)
  const [savingMetrika, setSavingMetrika] = useState(false)
  const [testing, setTesting] = useState(false)
  const [tokenVisible, setTokenVisible] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([fetchIntegrationSettings(), fetchSiteSettings()])
      .then(([integration, settings]) => {
        if (!active) return
        if (integration) setTelegram({ ...EMPTY_INTEGRATION, ...integration })
        if (settings) setMetrika(settings.metrika_id ?? '')
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const postToken = (telegram.telegram_post_token || telegram.telegram_bot_token || '').trim()
  const telegramReady = Boolean(postToken && telegram.telegram_channel)

  const saveTelegram = async () => {
    setSavingTelegram(true)
    try {
      const saved = await saveIntegrationSettings({
        telegram_bot_token: telegram.telegram_bot_token?.trim() || '',
        telegram_post_token: telegram.telegram_post_token?.trim() || '',
        telegram_channel: telegram.telegram_channel?.trim() || '',
        telegram_posting: telegram.telegram_posting,
      })
      setTelegram({ ...EMPTY_INTEGRATION, ...saved })
      show('Настройки Telegram сохранены', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSavingTelegram(false)
    }
  }

  const testTelegram = async () => {
    if (!telegramReady) {
      show('Сначала впишите токен бота и канал', 'error')
      return
    }
    setTesting(true)
    try {
      await sendTelegramTest(postToken, telegram.telegram_channel!.trim())
      show('Сообщение отправлено в канал', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setTesting(false)
    }
  }

  const saveMetrika = async () => {
    setSavingMetrika(true)
    try {
      const clean = metrika.replace(/\D/g, '')
      await saveSiteSettings({ metrika_id: clean || null })
      setMetrika(clean)
      clearSiteSettingsCache()
      show('Счётчик Метрики сохранён', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSavingMetrika(false)
    }
  }

  if (loading) return <RowSkeleton count={3} />

  return (
    <div className="space-y-3">
      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <Send size={16} className="text-brand-600" />
          Telegram-канал
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Парсер сам публикует новые объявления в ваш канал. Нужен бот: напишите @BotFather в Telegram,
          команда /newbot, затем добавьте бота администратором канала.
        </p>

        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Токен бота</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type={tokenVisible ? 'text' : 'password'}
                value={telegram.telegram_bot_token ?? ''}
                onChange={(event) => setTelegram({ ...telegram, telegram_bot_token: event.target.value })}
                placeholder="123456789:AAH..."
                autoComplete="off"
                className="field flex-1 font-mono text-[12px]"
              />
              <button
                type="button"
                onClick={() => setTokenVisible(!tokenVisible)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200"
                aria-label={tokenVisible ? 'Скрыть токен' : 'Показать токен'}
              >
                {tokenVisible ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Ключ бота для публикаций</span>
            <input
              type="password"
              value={telegram.telegram_post_token ?? ''}
              onChange={(event) => setTelegram({ ...telegram, telegram_post_token: event.target.value })}
              placeholder="Оставьте пустым, если публикует тот же бот"
              autoComplete="off"
              className="field mt-1 w-full font-mono text-[12px]"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              Нужен, когда для входа через Telegram используется один бот, а в канал пишет другой.
              Этот бот должен быть администратором канала.
            </span>
          </label>

          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-600">Канал</span>
            <input
              value={telegram.telegram_channel ?? ''}
              onChange={(event) => setTelegram({ ...telegram, telegram_channel: event.target.value })}
              placeholder="@avizo_by"
              className="field mt-1 w-full"
            />
            <span className="mt-1 block text-[11px] text-slate-400">
              Имя канала с собакой (@name) или числовой id вида -1001234567890.
            </span>
          </label>

          <Toggle
            checked={telegram.telegram_posting}
            onChange={(value) => setTelegram({ ...telegram, telegram_posting: value })}
            label="Публиковать новые объявления"
            hint="До 8 сообщений за один прогон парсера, только новые карточки."
          />

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void saveTelegram()} disabled={savingTelegram} className="btn-primary px-4">
              {savingTelegram ? <Loader2 size={15} className="animate-spin" /> : null}
              Сохранить
            </button>
            <button
              type="button"
              onClick={() => void testTelegram()}
              disabled={testing}
              className="btn-ghost px-4"
            >
              {testing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              Проверить связь
            </button>
          </div>

          <p className={cn('text-[11.5px] font-semibold', telegramReady ? 'text-emerald-600' : 'text-amber-600')}>
            {telegramReady
              ? telegram.telegram_posting
                ? 'Готово: автопостинг включён'
                : 'Готово: автопостинг выключен'
              : 'Не хватает токена или канала'}
          </p>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[14px] font-bold text-slate-900">
          <BarChart3 size={16} className="text-brand-600" />
          Яндекс.Метрика
        </h2>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
          Номер счётчика из адреса metrika.yandex.ru/counter/<b>XXXXXXXX</b>. Счётчик начнёт работать сразу
          после сохранения, пересобирать сайт не нужно.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="min-w-[160px] flex-1">
            <span className="text-[11.5px] font-semibold text-slate-600">Номер счётчика</span>
            <input
              value={metrika}
              onChange={(event) => setMetrika(event.target.value)}
              placeholder="12345678"
              inputMode="numeric"
              className="field mt-1 w-full"
            />
          </label>
          <button type="button" onClick={() => void saveMetrika()} disabled={savingMetrika} className="btn-primary px-4">
            {savingMetrika ? <Loader2 size={15} className="animate-spin" /> : null}
            Сохранить
          </button>
        </div>
        {metrika && (
          <p className="mt-2 text-[11.5px] font-semibold text-emerald-600">
            Счётчик {metrika} подключён
          </p>
        )}
      </section>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------

const PARSER_URL = 'https://github.com/sery2013/avizo.by/actions/workflows/parser.yml'

function ParserAdmin() {
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
        <h2 className="text-[15px] font-bold text-slate-900">Автопарсер объявлений</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-500">
          GitHub собирает новые объявления с площадок несколько раз в час. Если объявлений давно не прибавлялось —
          запустите сбор вручную: откроется страница парсера, нажмите там «Run workflow», затем ещё раз «Run workflow».
        </p>
        <a
          href={PARSER_URL}
          target="_blank"
          rel="noreferrer"
          className="btn-primary mt-3 inline-flex items-center gap-2 px-4"
        >
          <RefreshCw size={15} />
          Открыть парсер на GitHub
        </a>
        <p className="mt-2 text-[11.5px] text-slate-400">Сбор идёт порциями по 8–12 минут, новые объявления появляются сразу после каждой порции.</p>
      </div>

      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
        <h3 className="text-[13.5px] font-semibold text-slate-900">Откуда берём объявления</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
          Onliner, Realt, GoHome, Kufar, VK, Telegram-каналы и Anika.by. Объявления риелторов, агентств и «сниму
          квартиру» отбрасываются автоматически.
        </p>
        <h3 className="mt-3 text-[13.5px] font-semibold text-slate-900">Эти площадки закрыты для сбора</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
          minsk.oirr.by и ceny.by отвечают запретом доступа, edc.sale требует ввода капчи, у tolkai.by телефоны
          открываются только через раздел, закрытый в robots.txt. Их можно добавлять вручную.
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ads
// ---------------------------------------------------------------------------

function AdsAdmin() {
  const { user } = useAuth()
  const { show } = useToast()
  const [ads, setAds] = useState<Ad[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setAds(await fetchAdsAdmin())
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [show])

  useEffect(() => {
    void load()
  }, [load])

  const stats = useMemo(() => {
    const active = ads.filter((ad) => ad.is_active).length
    const clicks = ads.reduce((sum, ad) => sum + ad.clicks, 0)
    return { active, clicks, stories: ads.filter((ad) => ad.ad_type === 'story').length }
  }, [ads])

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        <MiniStat label="Активных" value={stats.active} icon={<Megaphone size={14} />} />
        <MiniStat label="Сторис" value={stats.stories} icon={<Sparkles size={14} />} />
        <MiniStat label="Клики" value={stats.clicks} icon={<MousePointerClick size={14} />} />
      </div>

      <button type="button" onClick={() => setFormOpen(true)} className="btn-primary mt-3 w-full">
        <Plus size={17} />
        Создать сторис или рекламу
      </button>

      <div className="mt-3.5 space-y-2.5">
        {loading ? (
          <RowSkeleton count={3} />
        ) : ads.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-[13px] text-slate-400">
            Рекламы пока нет. Создайте сторис или карточку в ленту.
          </p>
        ) : (
          ads.map((ad) => {
            const expired = ad.expires_at ? new Date(ad.expires_at).getTime() < Date.now() : false
            return (
              <div key={ad.id} className="card p-3">
                <div className="flex gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {ad.image_url ? (
                      <img src={ad.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full w-full place-items-center bg-amber-50 text-amber-500">
                        <Megaphone size={20} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-[13px] font-semibold text-slate-900">{ad.title}</p>
                      <span
                        className={cn(
                          'chip shrink-0',
                          ad.ad_type === 'story' ? 'bg-fuchsia-50 text-fuchsia-600' : 'bg-brand-50 text-brand-700',
                        )}
                      >
                        {ad.ad_type === 'story' ? 'Сторис' : 'Лента'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {ad.city}
                      {ad.ad_type === 'feed' && ad.target_tab !== 'all' ? ` · вкладка «${TAB_LABELS[ad.target_tab]}»` : ''}
                      {ad.expires_at ? ` · до ${formatDateShort(ad.expires_at)}` : ' · бессрочно'}
                    </p>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <MousePointerClick size={12} />
                        {ad.clicks} кликов
                      </span>
                      {!ad.is_active && <span className="text-slate-400">выключена</span>}
                      {expired && <span className="text-rose-500">истекла</span>}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === ad.id}
                    onClick={async () => {
                      setBusyId(ad.id)
                      try {
                        await toggleAd(ad.id, !ad.is_active)
                        await load()
                        show(ad.is_active ? 'Реклама выключена' : 'Реклама включена', 'success')
                      } catch (error) {
                        show(errorMessage(error), 'error')
                      } finally {
                        setBusyId(null)
                      }
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600"
                  >
                    {ad.is_active ? <EyeOff size={13} /> : <Eye size={13} />}
                    {ad.is_active ? 'Выключить' : 'Включить'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ad.id}
                    onClick={async () => {
                      if (!window.confirm(`Удалить рекламу «${ad.title}»?`)) return
                      setBusyId(ad.id)
                      try {
                        await deleteAd(ad.id)
                        await load()
                        show('Реклама удалена', 'success')
                      } catch (error) {
                        show(errorMessage(error), 'error')
                      } finally {
                        setBusyId(null)
                      }
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-rose-600"
                  >
                    <Trash2 size={13} />
                    Удалить
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      <AdFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        userId={user?.id ?? ''}
        onCreated={async () => {
          setFormOpen(false)
          await load()
        }}
      />
    </div>
  )
}

function AdFormSheet({
  open,
  onClose,
  userId,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  userId: string
  onCreated: () => Promise<void>
}) {
  const { show } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [type, setType] = useState<'story' | 'feed'>('story')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [city, setCity] = useState<string>('Вся Беларусь')
  const [targetTab, setTargetTab] = useState<TabKey | 'all'>('all')
  const [link, setLink] = useState('')
  const [days, setDays] = useState('14')
  const [image, setImage] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) {
      setType('story')
      setTitle('')
      setDescription('')
      setCity('Вся Беларусь')
      setTargetTab('all')
      setLink('')
      setDays('14')
      setImage(null)
    }
  }, [open])

  const upload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      setImage(await uploadListingImage(file, userId))
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setUploading(false)
    }
  }

  const submit = async () => {
    if (title.trim().length < 2) {
      show('Укажите заголовок', 'error')
      return
    }
    setSaving(true)
    try {
      await createAd(
        {
          title,
          description,
          image_url: image,
          ad_type: type,
          target_tab: targetTab,
          city,
          link_url: link.trim() || null,
          days: Number(days) || 0,
        },
        userId,
      )
      show('Реклама создана', 'success')
      await onCreated()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Новая реклама"
      subtitle="Сторис или нативная карточка в ленте"
      footer={
        <button type="button" onClick={() => void submit()} disabled={saving} className="btn-primary w-full">
          {saving && <Loader2 size={17} className="animate-spin" />}
          Создать
        </button>
      }
    >
      <div className="space-y-3.5 px-5 pb-6">
        <div>
          <span className="label">Тип</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('story')}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition',
                type === 'story' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600',
              )}
            >
              Сторис
            </button>
            <button
              type="button"
              onClick={() => setType('feed')}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition',
                type === 'feed' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600',
              )}
            >
              Карточка в ленте
            </button>
          </div>
        </div>

        <div>
          <span className="label">Картинка</span>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400"
          >
            {image ? (
              <img src={image} alt="" className="h-full w-full object-cover" />
            ) : uploading ? (
              <Loader2 size={22} className="animate-spin" />
            ) : (
              <span className="flex flex-col items-center gap-1.5">
                <ImagePlus size={22} />
                <span className="text-[11.5px] font-medium">Загрузить изображение</span>
              </span>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => void upload(event.target.files?.[0])}
          />
        </div>

        <label className="block">
          <span className="label">Заголовок</span>
          <input value={title} onChange={(event) => setTitle(event.target.value.slice(0, 120))} className="field" placeholder="Например, скидка 30% в кофейне" />
        </label>

        <label className="block">
          <span className="label">Текст</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value.slice(0, 500))}
            rows={3}
            className="field resize-none"
            placeholder="Короткое описание предложения"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">Город</span>
            <select value={city} onChange={(event) => setCity(event.target.value)} className="field">
              <option value={ALL_CITIES}>{ALL_CITIES}</option>
              {REGIONS.map((region) => (
                <optgroup key={region.id} label={region.label}>
                  {region.cities.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Срок, дней</span>
            <input
              value={days}
              onChange={(event) => setDays(event.target.value.replace(/[^\d]/g, ''))}
              inputMode="numeric"
              className="field"
              placeholder="14"
            />
          </label>
        </div>

        {type === 'feed' && (
          <label className="block">
            <span className="label">Показывать во вкладке</span>
            <select
              value={targetTab}
              onChange={(event) => setTargetTab(event.target.value as TabKey | 'all')}
              className="field"
            >
              <option value="all">Все вкладки</option>
              <option value="home">Квартиры</option>
              <option value="masters">Мастера</option>
              <option value="services">Услуги</option>
              <option value="deals">Акции</option>
            </select>
          </label>
        )}

        <label className="block">
          <span className="label">Ссылка перехода</span>
          <input value={link} onChange={(event) => setLink(event.target.value)} className="field" placeholder="https://…" />
        </label>

        <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-700">
          Сторис показываются в ленте сторис, карточки — каждые 5 объявлений. Клики считаются автоматически.
        </p>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Content moderation
// ---------------------------------------------------------------------------

const CONTENT_PAGE_SIZE = 15

function Pager({ page, total, onChange }: { page: number; total: number; onChange: (next: number) => void }) {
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
        className="btn-soft px-3.5 py-2 text-[12.5px] disabled:opacity-40"
      >
        Назад
      </button>
      <div className="flex items-center gap-1">
        {numbers.map((number, index) => (
          <span key={number} className="flex items-center gap-1">
            {index > 0 && number - numbers[index - 1] > 1 && <span className="px-0.5 text-[12px] text-slate-400">…</span>}
            <button
              type="button"
              onClick={() => onChange(number)}
              className={cn(
                'h-8 min-w-8 rounded-lg px-2 text-[12.5px] font-semibold',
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
        className="btn-soft px-3.5 py-2 text-[12.5px] disabled:opacity-40"
      >
        Дальше
      </button>
    </div>
  )
}

function ContentAdmin() {
  const { show } = useToast()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 350)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debounced])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setEntries(await fetchAllContent(debounced))
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [debounced, show])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (id: string, action: () => Promise<void>, message: string) => {
    setBusyId(id)
    try {
      await action()
      show(message, 'success')
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(entries.length / CONTENT_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * CONTENT_PAGE_SIZE
  const visibleEntries = entries.slice(pageStart, pageStart + CONTENT_PAGE_SIZE)

  const goToPage = (next: number) => {
    setPage(Math.min(Math.max(1, next), totalPages))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div>
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по объявлениям, городам, категориям"
          className="field pl-10"
        />
      </div>

      <p className="mt-2.5 text-[12px] text-slate-500">
        {loading
          ? 'Загружаем…'
          : entries.length === 0
            ? '0 записей'
            : `${pageStart + 1}–${pageStart + visibleEntries.length} из ${entries.length} ${plural(entries.length, 'запись', 'записи', 'записей')}`}
      </p>

      <div className="mt-2.5 space-y-2.5">
        {loading ? (
          <RowSkeleton count={4} />
        ) : entries.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-[13px] text-slate-400">
            Ничего не найдено
          </p>
        ) : (
          visibleEntries.map((entry) => {
            const kind = kindOf(entry)
            const item = entry.item
            const busy = busyId === item.id
            const vipActive = item.is_promoted && (!item.promoted_until || new Date(item.promoted_until).getTime() > Date.now())
            return (
              <div key={`${entry.kind}-${item.id}`} className="card p-3">
                <div className="flex gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {item.photos?.[0] ? (
                      <img src={item.photos[0]} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-slate-300">
                        {entry.kind === 'service' ? <Wrench size={18} /> : <Building2 size={18} />}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-[13px] font-semibold text-slate-900">{item.title}</p>
                      <span className="chip shrink-0 bg-slate-100 text-slate-500">{typeLabel(entry)}</span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                      <span>{item.city} · {formatDateShort(item.created_at)}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Eye size={10} />
                        {item.views ?? 0}
                      </span>
                      {item.bumped_at && <span className="text-amber-600">поднято {formatDateShort(item.bumped_at)}</span>}
                      {!item.is_active && <span>· скрыто</span>}
                    </p>
                    {vipActive && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-600">
                        <Sparkles size={10} />
                        VIP до {item.promoted_until ? formatDateShort(item.promoted_until) : '—'}
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <select
                    disabled={busy}
                    defaultValue=""
                    onChange={(event) => {
                      const days = Number(event.target.value)
                      event.target.value = ''
                      if (!days) return
                      void act(item.id, () => promoteListing(kind, item.id, days), `Закреплено на ${days} дн.`)
                    }}
                    className="rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200"
                  >
                    <option value="">Закрепить в топе…</option>
                    {[7, 14, 30, 60, 90, 180, 365].map((days) => (
                      <option key={days} value={days}>
                        {days === 365 ? '1 год' : `${days} дней`}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act(item.id, () => bumpListing(kind, item.id), 'Объявление поднято в ленте')}
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 ring-1 ring-brand-100"
                  >
                    <ArrowUp size={11} />
                    Поднять
                  </button>
                  {vipActive && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act(item.id, () => promoteListing(kind, item.id, 0), 'VIP снят')}
                      className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
                    >
                      Снять закреп
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(
                        item.id,
                        () => setListingActive(kind, item.id, !item.is_active),
                        item.is_active ? 'Объявление скрыто' : 'Объявление восстановлено',
                      )
                    }
                    className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
                  >
                    {item.is_active ? 'Скрыть' : 'Показать'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(`Удалить «${item.title}» безвозвратно?`)) return
                      void act(item.id, () => deleteListing(kind, item.id), 'Объявление удалено')
                    }}
                    className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600"
                  >
                    Удалить
                  </button>
                  {busy && <Loader2 size={14} className="mt-1 animate-spin text-slate-400" />}
                </div>
              </div>
            )
          })
        )}
      </div>

      {!loading && <Pager page={currentPage} total={totalPages} onChange={goToPage} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

function StatsAdmin() {
  const { show } = useToast()
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([fetchAdminStats(), fetchProfiles()])
      .then(([statsData, profilesData]) => {
        if (!active) return
        setStats(statsData)
        setProfiles(profilesData)
        setError(null)
      })
      .catch((loadError) => {
        if (active) {
          setError(errorMessage(loadError))
          show(errorMessage(loadError), 'error')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  if (loading) return <StatsSkeleton />

  if (error || !stats) {
    return (
      <div className="card p-5 text-center">
        <p className="text-[13.5px] font-semibold text-slate-800">Не удалось загрузить аналитику</p>
        <p className="mt-1 text-[12px] text-slate-500">{error}</p>
        <p className="mt-2 text-[11.5px] text-slate-400">
          Проверьте, что SQL-миграция применена: функция <code>admin_stats()</code>.
        </p>
      </div>
    )
  }

  const totalListings = stats.apartments + stats.services + stats.deals
  const maxCity = Math.max(1, ...stats.by_city.map((row) => row.count))

  return (
    <div>
      <AnalyticsBoundary>
        <AnalyticsBlock />
      </AnalyticsBoundary>

      <div className="grid grid-cols-2 gap-2.5">
        <BigStat label="Объявления" value={totalListings} icon={<Building2 size={16} />} tone="bg-brand-50 text-brand-600" />
        <BigStat label="Пользователи" value={stats.users} icon={<Users size={16} />} tone="bg-emerald-50 text-emerald-600" />
        <BigStat label="Отзывы" value={stats.reviews} icon={<Star size={16} />} tone="bg-amber-50 text-amber-600" />
        <BigStat
          label="Клики по рекламе"
          value={stats.ad_clicks}
          icon={<MousePointerClick size={16} />}
          tone="bg-fuchsia-50 text-fuchsia-600"
        />
      </div>

      <div className="card mt-3 p-4">
        <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
          <TrendingUp size={15} className="text-brand-600" />
          Объявления по городам
        </h3>
        <div className="mt-3 space-y-2">
          {stats.by_city.length === 0 && <p className="text-[12px] text-slate-400">Пока нет активных объявлений</p>}
          {stats.by_city.map((row) => (
            <div key={row.city} className="flex items-center gap-2">
              <span className="w-24 shrink-0 truncate text-[11.5px] text-slate-600">{row.city}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500"
                  style={{ width: `${(row.count / maxCity) * 100}%` }}
                />
              </span>
              <span className="w-7 shrink-0 text-right text-[11px] font-semibold text-slate-500">{row.count}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card mt-3 p-4">
        <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
          <Users size={15} className="text-emerald-600" />
          Пользователи
        </h3>
        <div className="mt-2 divide-y divide-slate-50">
          {profiles.map((profile) => (
            <div key={profile.id} className="flex items-center gap-2.5 py-2.5">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />
              ) : (
                <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-[10.5px] font-bold text-slate-500">
                  {initials(profile.full_name, profile.email)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-slate-800">
                  {profile.full_name || 'Без имени'}
                  {profile.is_admin && (
                    <span className="ml-1.5 rounded bg-slate-900 px-1 py-0.5 text-[9px] font-bold text-white">ADMIN</span>
                  )}
                </p>
                <p className="truncate text-[11px] text-slate-400">{profile.email}</p>
              </div>
              <span className="shrink-0 text-[10.5px] text-slate-400">{formatDateShort(profile.created_at)}</span>
            </div>
          ))}
          {profiles.length === 0 && <p className="py-3 text-[12px] text-slate-400">Пользователей пока нет</p>}
        </div>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
        <CalendarClock size={12} />
        Данные обновляются при открытии вкладки
      </p>
    </div>
  )
}

const ANALYTICS_PERIODS = [
  { key: '7', label: '7 дней', days: 7, bucket: 'day' as const },
  { key: '30', label: '30 дней', days: 30, bucket: 'day' as const },
  { key: '90', label: '90 дней', days: 90, bucket: 'week' as const },
  { key: 'month', label: 'Этот месяц', days: 0, bucket: 'day' as const },
  { key: 'year', label: 'Год', days: 365, bucket: 'month' as const },
  { key: 'all', label: 'Всё время', days: -1, bucket: 'month' as const },
]

function analyticsRange(key: string): { from: Date; to: Date; bucket: 'day' | 'week' | 'month' } {
  const now = new Date()
  const to = new Date(now.getTime() + 60000)
  const period = ANALYTICS_PERIODS.find((entry) => entry.key === key) ?? ANALYTICS_PERIODS[1]

  if (period.key === 'month') {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to, bucket: 'day' }
  }
  if (period.key === 'all') {
    return { from: new Date(2025, 0, 1), to, bucket: 'month' }
  }
  const from = new Date(now)
  from.setDate(from.getDate() - (period.days - 1))
  from.setHours(0, 0, 0, 0)
  return { from, to, bucket: period.bucket }
}

function bucketLabel(value: string, bucket: 'day' | 'week' | 'month'): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  if (bucket === 'month') {
    return date.toLocaleDateString('ru-RU', { month: 'short', year: '2-digit' })
  }
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
}

class AnalyticsBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="card p-4 text-[12px] text-slate-500">
          Не удалось показать аналитику. Остальная статистика ниже работает.
        </div>
      )
    }
    return this.props.children
  }
}

function AnalyticsBlock() {
  const { show } = useToast()
  const [period, setPeriod] = useState('30')
  const [data, setData] = useState<AnalyticsSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const { from, to, bucket } = analyticsRange(period)
    setLoading(true)
    fetchAnalytics(from, to, bucket)
      .then((result) => {
        if (!active) return
        setData(result)
        setError(null)
      })
      .catch((loadError) => {
        if (!active) return
        setError(errorMessage(loadError))
        show(errorMessage(loadError), 'error')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [period, show])

  const totals = data?.totals
  const series = useMemo<AnalyticsPoint[]>(() => {
    if (!data) return []
    if (data.bucket !== 'day') return data.series
    const byDay = new Map(data.series.map((point) => [point.bucket.slice(0, 10), point]))
    const start = new Date(data.from)
    const end = new Date(data.to)
    const first = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
    const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate())
    const filled: AnalyticsPoint[] = []
    for (let ts = first; ts <= last; ts += 86400000) {
      const key = new Date(ts).toISOString().slice(0, 10)
      filled.push(
        byDay.get(key) ?? {
          bucket: new Date(ts).toISOString(),
          site_views: 0,
          listing_views: 0,
          contact_clicks: 0,
          visitors: 0,
        },
      )
    }
    return filled
  }, [data])
  const peak = Math.max(1, ...series.map((point) => Math.max(point.site_views, point.listing_views)))
  const bucket = data?.bucket ?? 'day'

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
          <BarChart3 size={15} className="text-brand-600" />
          Аналитика сайта
        </h3>
        <div className="flex items-center gap-1 overflow-x-auto">
          {ANALYTICS_PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setPeriod(item.key)}
              className={cn(
                'shrink-0 rounded-lg px-2 py-1 text-[11.5px] font-semibold transition',
                period === item.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !data && <div className="skeleton mt-3 h-24 rounded-xl" />}

      {error && !loading && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{error}</p>
      )}

      {totals && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <BigStat label="Просмотры сайта" value={totals.site_views} icon={<Eye size={16} />} tone="bg-brand-50 text-brand-600" />
            <BigStat label="Просмотры объявлений" value={totals.listing_views} icon={<TrendingUp size={16} />} tone="bg-indigo-50 text-indigo-600" />
            <BigStat label="Клики по контактам" value={totals.contact_clicks} icon={<MousePointerClick size={16} />} tone="bg-emerald-50 text-emerald-600" />
            <BigStat label="Посетители" value={totals.visitors} icon={<Users size={16} />} tone="bg-amber-50 text-amber-600" />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
            <span>Новых объявлений: <b className="text-slate-800">{data?.new_listings ?? 0}</b></span>
            <span>Новых пользователей: <b className="text-slate-800">{data?.new_users ?? 0}</b></span>
            <span className="flex items-center gap-1"><CalendarRange size={11} /> {ANALYTICS_PERIODS.find((item) => item.key === period)?.label}</span>
          </div>

          {series.length === 0 ? (
            <p className="mt-3 rounded-xl bg-slate-50 px-3 py-3 text-[12px] text-slate-500">
              За выбранный период событий ещё нет. Статистика начнёт собираться с момента публикации обновления.
            </p>
          ) : (
            <>
              <div className="mt-4 flex h-32 items-end gap-1 overflow-x-auto">
                {series.map((point) => (
                  <div key={point.bucket} className="flex min-w-[10px] flex-1 flex-col items-center justify-end gap-1">
                    <div className="flex h-24 w-full items-end justify-center gap-0.5">
                      <span
                        className="w-1/2 rounded-t bg-brand-500/80"
                        style={{ height: `${Math.max(2, (point.site_views / peak) * 100)}%` }}
                        title={`${bucketLabel(point.bucket, bucket)}: ${point.site_views} просмотров сайта`}
                      />
                      <span
                        className="w-1/2 rounded-t bg-indigo-400/80"
                        style={{ height: `${Math.max(2, (point.listing_views / peak) * 100)}%` }}
                        title={`${bucketLabel(point.bucket, bucket)}: ${point.listing_views} просмотров объявлений`}
                      />
                    </div>
                    <span className="whitespace-nowrap text-[9px] text-slate-400">{bucketLabel(point.bucket, bucket)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-3 text-[10.5px] text-slate-500">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-brand-500/80" /> просмотры сайта</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-indigo-400/80" /> просмотры объявлений</span>
              </div>
            </>
          )}

          {(data?.top_listings.length ?? 0) > 0 && (
            <div className="mt-4">
              <p className="text-[12px] font-bold text-slate-700">Топ объявлений</p>
              <div className="mt-1.5 divide-y divide-slate-50">
                {data?.top_listings.map((row) => (
                  <div key={`${row.kind}-${row.id}`} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-semibold text-slate-800">{row.title || 'Без названия'}</p>
                      <p className="truncate text-[10.5px] text-slate-400">
                        {TAB_LABELS[row.kind === 'apartment' ? 'home' : row.kind === 'deal' ? 'deals' : 'services']} · {row.city || '—'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-600">
                      <Eye size={10} className="mr-0.5 inline" />
                      {row.views}
                    </span>
                    <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                      <MousePointerClick size={10} className="mr-0.5 inline" />
                      {row.clicks}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(data?.by_city.length ?? 0) > 0 && (
            <div className="mt-4">
              <p className="text-[12px] font-bold text-slate-700">Просмотры по городам</p>
              <div className="mt-1.5 space-y-1.5">
                {data?.by_city.slice(0, 8).map((row) => {
                  const maxCityViews = Math.max(1, ...(data?.by_city ?? []).map((entry) => entry.views))
                  return (
                    <div key={row.city} className="flex items-center gap-2">
                      <span className="w-24 shrink-0 truncate text-[11px] text-slate-600">{row.city}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className="block h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500"
                          style={{ width: `${(row.views / maxCityViews) * 100}%` }}
                        />
                      </span>
                      <span className="w-8 shrink-0 text-right text-[10.5px] font-semibold text-slate-500">{row.views}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function MiniStat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="card px-3 py-2.5">
      <span className="flex items-center gap-1 text-[10.5px] font-medium text-slate-400">
        {icon}
        {label}
      </span>
      <p className="mt-1 text-[18px] font-extrabold leading-none text-slate-900">{value}</p>
    </div>
  )
}

function BigStat({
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
      <p className="mt-2 text-[22px] font-extrabold leading-none tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-[11px] text-slate-500">{label}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Футер и контакты
// ---------------------------------------------------------------------------

const EMPTY_SETTINGS: SiteSettings = {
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
  home_limit: 9,
  notify_sound_enabled: true,
  notify_popup_enabled: true,
  updated_at: '',
}

const SETTINGS_FIELDS: Array<{
  key: keyof Omit<SiteSettings, 'id' | 'updated_at'>
  label: string
  hint: string
  placeholder: string
  textarea?: boolean
  max?: number
  group?: 'seo'
}> = [
  {
    key: 'site_name',
    group: 'seo',
    label: 'Название сайта',
    hint: 'Логотип, заголовок вкладки и подпись в результатах поиска. Пусто — Avizo BY',
    placeholder: 'Avizo BY',
    max: 30,
  },
  {
    key: 'seo_title',
    group: 'seo',
    label: 'Заголовок главной страницы',
    hint: 'Строка, которую видно в Яндексе и Google. Оптимально 50–70 символов. Пусто — значение по умолчанию',
    placeholder: 'Avizo BY — квартиры, мастера, услуги и акции в городах Беларуси',
    textarea: true,
    max: 70,
  },
  {
    key: 'seo_description',
    group: 'seo',
    label: 'Описание для поисковиков',
    hint: '2 предложения под заголовком в поиске. Оптимально 140–165 символов',
    placeholder: 'Квартиры от собственников, мастера по ремонту, услуги и скидки в городах Беларуси…',
    textarea: true,
    max: 165,
  },
  {
    key: 'brand_tagline',
    label: 'Подпись под логотипом',
    hint: 'Короткая строка рядом с названием в футере',
    placeholder: 'городской сервис Беларуси',
  },
  {
    key: 'about',
    label: 'О проекте',
    hint: '1–3 предложения: что делает Avizo BY',
    placeholder: 'Жильё, мастера и услуги в городах Беларуси…',
    textarea: true,
  },
  { key: 'phone', label: 'Телефон', hint: 'Показывается ссылкой «позвонить»', placeholder: '+375 29 000-00-00' },
  { key: 'email', label: 'E-mail', hint: 'Почта для связи', placeholder: 'hello@avizo.by' },
  { key: 'telegram', label: 'Telegram', hint: 'Аккаунт поддержки, без @', placeholder: 'avizo_by' },
  {
    key: 'telegram_channel',
    label: 'Канал в Telegram',
    hint: 'Имя канала без @ — появится отдельной строкой в контактах',
    placeholder: 'avizo_by_news',
  },
  { key: 'instagram', label: 'Instagram', hint: 'Имя аккаунта без @', placeholder: 'avizo.by' },
  {
    key: 'telegram_bot',
    label: 'Бот для входа через Telegram',
    hint: 'Username без @ — включает кнопку «Войти через Telegram». Токен этого же бота — в разделе «Telegram-канал» выше. Пусто — кнопки нет',
    placeholder: 'avizo_by_login_bot',
  },
  { key: 'address', label: 'Адрес', hint: 'Город, улица, офис — по желанию', placeholder: 'Минск, ул. Немига 5' },
  { key: 'working_hours', label: 'Часы работы', hint: 'Например, пн–пт 9:00–18:00', placeholder: 'пн–пт 9:00–18:00' },
  {
    key: 'footer_note',
    label: 'Строка внизу',
    hint: 'Мелкий текст справа в нижней полосе',
    placeholder: 'Объявления публикуют пользователи. Мы не берём комиссию за просмотры.',
    textarea: true,
  },
]

function SettingsFieldList({
  fields,
  form,
  onChange,
  bare,
}: {
  fields: typeof SETTINGS_FIELDS
  form: SiteSettings
  onChange: (key: keyof SiteSettings, value: string) => void
  bare?: boolean
}) {
  const body = fields.map(({ key, label, hint, placeholder, textarea, max }) => {
    const value = String(form[key] ?? '')
    return (
      <label key={key} className={bare ? 'block p-4' : 'block border-t border-slate-100 p-4 first:border-t-0'}>
        <span className="text-[12.5px] font-semibold text-slate-800">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">{hint}</span>
        {textarea ? (
          <textarea
            value={value}
            onChange={(event) => onChange(key, event.target.value)}
            placeholder={placeholder}
            rows={2}
            className="field mt-2 resize-y"
          />
        ) : (
          <input
            value={value}
            onChange={(event) => onChange(key, event.target.value)}
            placeholder={placeholder}
            className="field mt-2"
          />
        )}
        {max ? (
          <span
            className={cn(
              'mt-1 block text-right text-[11px] tabular-nums',
              value.length > max ? 'text-rose-500' : 'text-slate-400',
            )}
          >
            {value.length} / {max}
          </span>
        ) : null}
      </label>
    )
  })
  return bare ? <>{body}</> : <div className="card">{body}</div>
}

function Toggle({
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
        <span className="block text-[12.5px] font-semibold text-slate-800">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">{hint}</span>
      </span>
    </label>
  )
}

function NotificationsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<SiteSettings>(EMPTY_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchSiteSettings()
      .then((data) => {
        if (active && data) setForm({ ...EMPTY_SETTINGS, ...data })
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const save = async (patch: Partial<SiteSettings>, message: string) => {
    setSaving(true)
    try {
      await saveSiteSettings(patch)
      clearSiteSettingsCache()
      show(message, 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (key: 'notify_sound_enabled' | 'notify_popup_enabled', value: boolean) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    await save({ [key]: value } as Partial<SiteSettings>, value ? 'Включено' : 'Выключено')
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="flex items-center gap-1.5 text-[14px] font-bold text-slate-900">
          <Bell size={15} className="text-brand-600" />
          Уведомления о сообщениях
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Когда пользователю пишут по объявлению, сообщение приходит в реальном времени — без перезагрузки
          страницы. Звук и всплывающая подсказка включаются здесь.
        </p>
      </div>

      <div className="card divide-y divide-slate-100">
        <Toggle
          checked={form.notify_sound_enabled}
          onChange={(value) => void toggle('notify_sound_enabled', value)}
          label="Звук нового сообщения"
          hint="Короткий сигнал в браузере, как в соцсетях. Звук включается после первого клика по сайту — так требуют браузеры."
        />
        <Toggle
          checked={form.notify_popup_enabled}
          onChange={(value) => void toggle('notify_popup_enabled', value)}
          label="Всплывающая подсказка"
          hint="Небольшое уведомление внизу экрана с текстом сообщения."
        />
      </div>

      <div className="card p-4">
        <p className="text-[12.5px] font-bold text-slate-800">Как это работает</p>
        <ul className="mt-1.5 space-y-1.5 text-[11.5px] leading-relaxed text-slate-500">
          <li>
            Доставка сообщений идёт через <b className="text-slate-700">Supabase Realtime</b> — это встроенный
            канал проекта, отдельные сервисы вроде Pusher не нужны: нет аккаунтов, ключей и оплаты.
          </li>
          <li>
            Pusher (и его аналоги) требует серверный секретный ключ, поэтому подключить его только из браузера
            нельзя. Если понадобится именно Pusher — нужен серверный посредник (Supabase Edge Function),
            это отдельная задача.
          </li>
          <li>Сообщения хранятся в базе и не теряются, даже если получатель был офлайн.</li>
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => playChime()}
            className="rounded-lg bg-slate-900 px-3 py-2 text-[11.5px] font-semibold text-white"
          >
            Проверить звук
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void save(
                {
                  notify_sound_enabled: form.notify_sound_enabled,
                  notify_popup_enabled: form.notify_popup_enabled,
                },
                'Настройки уведомлений сохранены',
              )
            }
            className="rounded-lg bg-brand-600 px-3 py-2 text-[11.5px] font-semibold text-white disabled:opacity-60"
          >
            {saving ? 'Сохраняем…' : 'Сохранить'}
          </button>
        </div>
      </div>
    </div>
  )
}

function SettingsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<SiteSettings>(EMPTY_SETTINGS)
  const [initialPrivacy, setInitialPrivacy] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchSiteSettings()
      .then((data) => {
        if (active && data) {
          setForm({ ...EMPTY_SETTINGS, ...data })
          setInitialPrivacy(data.privacy_body ?? '')
        }
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const update = (key: keyof SiteSettings, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const save = async () => {
    setSaving(true)
    try {
      const patch: Partial<SiteSettings> = {}
      SETTINGS_FIELDS.forEach(({ key }) => {
        const value = String(form[key] ?? '').trim()
        ;(patch as Record<string, string>)[key] = value
      })
      patch.home_limit = Math.min(Math.max(Number(form.home_limit) || 9, 3), 24)
      patch.privacy_body = String(form.privacy_body ?? '').trim()
      if (patch.privacy_body !== initialPrivacy.trim()) {
        patch.privacy_updated_at = new Date().toISOString()
      }
      await saveSiteSettings(patch)
      clearSiteSettingsCache()
      setInitialPrivacy(patch.privacy_body ?? '')
      show('Футер сохранён', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Футер сайта</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Эти данные видят все посетители внизу каждой страницы: контакты, описание проекта и мелкая строка.
          Пустые поля просто не показываются.
        </p>
      </div>

      <div className="card p-4">
        <label className="block">
          <span className="text-[12.5px] font-semibold text-slate-800">Объявлений на главной</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">
            Сколько карточек показывать в блоке «Свежие объявления». От 3 до 24, по умолчанию 9.
          </span>
          <input
            type="number"
            min={3}
            max={24}
            value={form.home_limit}
            onChange={(event) => setForm((prev) => ({ ...prev, home_limit: Number(event.target.value) }))}
            className="field mt-2 w-28"
          />
        </label>
      </div>

      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Название и описание для поисковиков</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Так сайт выглядит в Яндексе и Google: заголовок строкой и описание под ним. Эти же значения
          попадают в ссылки при пересылке в Telegram и соцсети. Пустое поле — показываем значение по умолчанию.
          Посетители увидят правки сразу, а поисковики — после ближайшего обновления сайта.
        </p>
      </div>

      <SettingsFieldList fields={SETTINGS_FIELDS.filter((field) => field.group === 'seo')} form={form} onChange={update} />

      <div className="card divide-y divide-slate-100">
        <SettingsFieldList
          fields={SETTINGS_FIELDS.filter((field) => field.group !== 'seo')}
          form={form}
          onChange={update}
          bare
        />
      </div>

      <div className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[14px] font-bold text-slate-900">Политика конфиденциальности</p>
            <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
              Отдельная страница, ссылка на неё — внизу каждой страницы сайта. Разметка простая: строка с «## »
              в начале становится заголовком, с «- » — пунктом списка, пустая строка — новый абзац.
            </p>
          </div>
          <Link
            to="/privacy"
            target="_blank"
            className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600 transition hover:bg-slate-200"
          >
            Открыть
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, privacy_body: DEFAULT_PRIVACY_POLICY }))}
            className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600 transition hover:bg-slate-200"
          >
            Вставить готовый текст
          </button>
          {form.privacy_body?.trim() ? (
            <span className="text-[11.5px] text-slate-400">
              Своя редакция · {form.privacy_body.trim().length} символов
            </span>
          ) : (
            <span className="text-[11.5px] text-slate-400">Пусто — показывается готовый текст по умолчанию</span>
          )}
        </div>

        <textarea
          value={form.privacy_body ?? ''}
          onChange={(event) => update('privacy_body', event.target.value)}
          rows={16}
          placeholder="Оставьте пустым, чтобы показывать готовый текст. Или вставьте свою редакцию."
          className="field mt-2 resize-y font-mono text-[12px] leading-relaxed"
        />
        {form.privacy_updated_at ? (
          <p className="mt-1.5 text-[11px] text-slate-400">
            На странице показывается «Редакция от{' '}
            {new Date(form.privacy_updated_at).toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
            » — дата обновится при сохранении изменённого текста.
          </p>
        ) : null}
      </div>

      <button type="button" onClick={save} disabled={saving} className="btn-primary w-full">
        {saving ? <Loader2 size={16} className="animate-spin" /> : null}
        {saving ? 'Сохраняем…' : 'Сохранить футер'}
      </button>
    </div>
  )
}

const REPORT_REASONS: Record<string, string> = {
  scam: 'Мошенничество',
  wrong_data: 'Неверные данные',
  spam: 'Спам или дубль',
  no_answer: 'Автор не отвечает',
  other: 'Другое',
}

const moderationKey = (item: ModerationItem) => `${item.kind}:${item.id}`

function ModerationAdmin() {
  const { show } = useToast()
  const [items, setItems] = useState<ModerationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await fetchModerationQueue())
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [show])

  useEffect(() => {
    void load()
  }, [load])

  const decide = async (item: ModerationItem, action: 'ok' | 'hide') => {
    setBusyId(item.id)
    try {
      if (action === 'hide') {
        await setModerationStatus(item.kind, item.id, 'spam')
        await setListingActive(item.kind, item.id, false)
        show('Объявление скрыто', 'success')
      } else {
        await setModerationStatus(item.kind, item.id, 'ok')
        show('Помечено как нормальное', 'success')
      }
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const flagged = items.filter((item) => item.ai_status && item.ai_status !== 'ok')
  const unchecked = items.filter((item) => !item.ai_status)
  const totalPages = Math.max(1, Math.ceil(items.length / CONTENT_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageStart = (currentPage - 1) * CONTENT_PAGE_SIZE
  const visibleItems = items.slice(pageStart, pageStart + CONTENT_PAGE_SIZE)
  const allSelected = visibleItems.length > 0 && visibleItems.every((item) => selected.has(moderationKey(item)))

  const toggleOne = (key: string) => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleAll = () => {
    setSelected((previous) => {
      const next = new Set(previous)
      for (const item of visibleItems) {
        const key = moderationKey(item)
        if (allSelected) next.delete(key)
        else next.add(key)
      }
      return next
    })
  }

  const goToPage = (next: number) => {
    setPage(Math.min(Math.max(1, next), totalPages))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const applyBulk = async (action: 'ok' | 'hide') => {
    const targets = items.filter((item) => selected.has(moderationKey(item)))
    if (!targets.length) return
    setBulkBusy(true)
    try {
      for (const item of targets) {
        if (action === 'hide') {
          await setModerationStatus(item.kind, item.id, 'spam')
          await setListingActive(item.kind, item.id, false)
        } else {
          await setModerationStatus(item.kind, item.id, 'ok')
        }
      }
      show(action === 'hide' ? `Скрыто: ${targets.length}` : `Одобрено: ${targets.length}`, 'success')
      setSelected(new Set())
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBulkBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Проверка объявлений</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Модель проверяет новые объявления каждые полчаса и помечает подозрительные. Здесь — очередь на ручную
          проверку: {flagged.length} с замечаниями и {unchecked.length} ещё не проверенных.
        </p>

        {items.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <label className="flex items-center gap-2 text-[12px] font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="h-4 w-4 rounded border-slate-300 accent-brand-600"
              />
              Выбрать на странице
            </label>
            <span className="text-[12px] text-slate-400">
              {pageStart + 1}–{pageStart + visibleItems.length} из {items.length} · выбрано: {selected.size}
            </span>
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => void applyBulk('ok')}
                disabled={bulkBusy || selected.size === 0}
                className="btn-soft px-3 py-1.5 text-[12px] disabled:opacity-40"
              >
                {bulkBusy ? <Loader2 size={13} className="animate-spin" /> : null}
                Одобрить выбранные
              </button>
              <button
                type="button"
                onClick={() => void applyBulk('hide')}
                disabled={bulkBusy || selected.size === 0}
                className="btn-primary px-3 py-1.5 text-[12px] disabled:opacity-40"
              >
                Скрыть выбранные
              </button>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <StatsSkeleton />
      ) : items.length === 0 ? (
        <div className="card p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
            <ShieldCheck size={22} />
          </div>
          <p className="mt-3 text-[14px] font-semibold text-slate-800">Очередь пуста</p>
          <p className="mt-1 text-[12.5px] text-slate-500">Все объявления проверены.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => (
            <div key={`${item.kind}-${item.id}`} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <input
                  type="checkbox"
                  checked={selected.has(moderationKey(item))}
                  onChange={() => toggleOne(moderationKey(item))}
                  className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-600"
                  aria-label="Выбрать объявление"
                />
                <div className="min-w-0 flex-1">
                  <Link to={`/listing/${item.kind}/${item.id}`} className="line-clamp-2 text-[13.5px] font-bold text-slate-900 hover:text-brand-700">
                    {item.title}
                  </Link>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {item.kind === 'apartment' ? 'Квартира' : item.kind === 'service' ? 'Услуга' : 'Акция'} · {item.city}
                  </p>
                </div>
                <span
                  className={cn(
                    'chip shrink-0',
                    item.ai_status === 'suspect' && 'bg-amber-50 text-amber-700',
                    item.ai_status === 'spam' && 'bg-rose-50 text-rose-600',
                    item.ai_status === 'offtopic' && 'bg-violet-50 text-violet-700',
                    !item.ai_status && 'bg-slate-100 text-slate-500',
                  )}
                >
                  {item.ai_status === 'suspect'
                    ? 'подозрительное'
                    : item.ai_status === 'spam'
                      ? 'спам'
                      : item.ai_status === 'offtopic'
                        ? 'не тот раздел'
                        : 'не проверено'}
                </span>
              </div>

              {item.ai_reason && (
                <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] leading-relaxed text-slate-600">
                  {item.ai_reason}
                </p>
              )}

              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void decide(item, 'ok')}
                  disabled={busyId === item.id}
                  className="btn-soft flex-1 py-2 text-[12.5px]"
                >
                  {busyId === item.id ? <Loader2 size={14} className="animate-spin" /> : 'Всё в порядке'}
                </button>
                <button
                  type="button"
                  onClick={() => void decide(item, 'hide')}
                  disabled={busyId === item.id}
                  className="btn-primary flex-1 py-2 text-[12.5px]"
                >
                  Скрыть
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && <Pager page={currentPage} total={totalPages} onChange={goToPage} />}
    </div>
  )
}

function ReportsAdmin() {
  const { show } = useToast()
  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [onlyNew, setOnlyNew] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchReports(onlyNew ? 'new' : 'all')
      setReports(data)
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [onlyNew, show])

  useEffect(() => {
    void load()
  }, [load])

  const decide = async (report: Report, action: 'hide' | 'reject') => {
    setBusyId(report.id)
    try {
      if (action === 'hide') {
        await setListingActive(report.item_type, report.item_id, false)
        await updateReport(report.id, { status: 'resolved', admin_note: 'Объявление скрыто' })
        show('Объявление скрыто', 'success')
      } else {
        await updateReport(report.id, { status: 'rejected' })
        show('Жалоба отклонена', 'success')
      }
      await load()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="card flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-[14px] font-bold text-slate-900">Жалобы пользователей</p>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            Жалобы не видны другим пользователям. Скрытие объявления убирает его из ленты, автор его не удаляет.
          </p>
        </div>
        <button type="button" onClick={() => setOnlyNew((value) => !value)} className="btn-soft shrink-0 px-3 py-2 text-[12px]">
          {onlyNew ? 'Только новые' : 'Все'}
        </button>
      </div>

      {loading ? (
        <StatsSkeleton />
      ) : reports.length === 0 ? (
        <div className="card p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-500">
            <ShieldCheck size={22} />
          </div>
          <p className="mt-3 text-[14px] font-semibold text-slate-800">Жалоб нет</p>
          <p className="mt-1 text-[12.5px] text-slate-500">Здесь появятся обращения пользователей.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {reports.map((report) => (
            <div key={report.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold text-slate-900">
                    {REPORT_REASONS[report.reason] ?? report.reason}
                  </p>
                  <p className="mt-0.5 truncate text-[12.5px] text-slate-500">
                    {report.item_title ?? 'Объявление удалено'} · {report.item_type === 'apartment' ? 'квартира' : report.item_type === 'service' ? 'услуга' : 'акция'}
                  </p>
                </div>
                <span className="chip shrink-0 bg-slate-100 text-slate-500">{formatDateShort(report.created_at)}</span>
              </div>

              {report.comment && (
                <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] leading-relaxed text-slate-600">
                  {report.comment}
                </p>
              )}

              <p className="mt-2 text-[11.5px] text-slate-400">
                Отправил: {report.reporter_name ?? 'пользователь'}
                {report.status !== 'new' && ` · ${report.status === 'resolved' ? 'решено' : 'отклонено'}`}
              </p>

              {report.status === 'new' && (
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void decide(report, 'hide')}
                    disabled={busyId === report.id}
                    className="btn-primary flex-1 py-2 text-[12.5px]"
                  >
                    {busyId === report.id ? <Loader2 size={14} className="animate-spin" /> : 'Скрыть объявление'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void decide(report, 'reject')}
                    disabled={busyId === report.id}
                    className="btn-soft px-3 py-2 text-[12.5px]"
                  >
                    Отклонить
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const EMPTY_AI: AiSettings = {
  openrouter_api_key: '',
  openrouter_model: AI_MODELS[0],
  vk_service_token: '',
  telegram_channels: '',
  updated_at: '',
}

function AiSettingsAdmin() {
  const { show } = useToast()
  const [form, setForm] = useState<AiSettings>(EMPTY_AI)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [showVk, setShowVk] = useState(false)

  useEffect(() => {
    let active = true
    fetchAiSettings()
      .then((data) => {
        if (active && data) setForm({ ...EMPTY_AI, ...data })
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const update = (key: keyof AiSettings, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const save = async () => {
    setSaving(true)
    try {
      await saveAiSettings({
        openrouter_api_key: form.openrouter_api_key.trim(),
        openrouter_model: form.openrouter_model,
        vk_service_token: form.vk_service_token.trim(),
        telegram_channels: form.telegram_channels.trim(),
      })
      show('Настройки парсера сохранены', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-56 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="card p-4">
        <p className="text-[14px] font-bold text-slate-900">Автопарсер объявлений</p>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          Скрипт каждые 30 минут собирает свежие объявления из Onliner, Realt, Telegram, VK и досок, а нейросеть
          отбрасывает риелторов и посуточную аренду. Ключи хранятся в базе: их читает только скрипт и админ.
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-slate-400">
          Без ключа OpenRouter парсер работает в упрощённом режиме: публикует только Onliner и Realt с готовыми
          данными, текстовые источники пропускает.
        </p>
      </div>

      <div className="card divide-y divide-slate-100">
        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">OpenRouter API key</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">Начинается с sk-or-v1-…</span>
          <div className="mt-2 flex gap-2">
            <input
              type={showKey ? 'text' : 'password'}
              value={form.openrouter_api_key}
              onChange={(event) => update('openrouter_api_key', event.target.value)}
              placeholder="sk-or-v1-…"
              autoComplete="off"
              className="field flex-1 font-mono text-[12.5px]"
            />
            <button
              type="button"
              onClick={() => setShowKey((value) => !value)}
              aria-label={showKey ? 'Скрыть ключ' : 'Показать ключ'}
              className="grid w-11 place-items-center rounded-xl bg-slate-100 text-slate-500"
            >
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">Модель</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">Чем дешевле модель, тем больше объявлений за прогон</span>
          <select
            value={form.openrouter_model}
            onChange={(event) => update('openrouter_model', event.target.value)}
            className="field mt-2"
          >
            {AI_MODELS.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
        </label>

        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">VK service token</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">
            Сервисный ключ приложения ВК. Без него ВКонтакте пропускается
          </span>
          <div className="mt-2 flex gap-2">
            <input
              type={showVk ? 'text' : 'password'}
              value={form.vk_service_token}
              onChange={(event) => update('vk_service_token', event.target.value)}
              placeholder="vk1.a…"
              autoComplete="off"
              className="field flex-1 font-mono text-[12.5px]"
            />
            <button
              type="button"
              onClick={() => setShowVk((value) => !value)}
              aria-label={showVk ? 'Скрыть ключ' : 'Показать ключ'}
              className="grid w-11 place-items-center rounded-xl bg-slate-100 text-slate-500"
            >
              {showVk ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        <label className="block p-4">
          <span className="text-[12.5px] font-semibold text-slate-800">Telegram-каналы</span>
          <span className="mt-0.5 block text-[11px] text-slate-400">
            Ники через запятую, без @. Например: podslushano_mogilev, arenda_brest
          </span>
          <textarea
            value={form.telegram_channels}
            onChange={(event) => update('telegram_channels', event.target.value)}
            rows={3}
            className="field mt-2 resize-y font-mono text-[12.5px]"
          />
        </label>
      </div>

      <button type="button" onClick={() => void save()} disabled={saving} className="btn-primary w-full">
        {saving ? <Loader2 size={16} className="animate-spin" /> : null}
        {saving ? 'Сохраняем…' : 'Сохранить настройки парсера'}
      </button>

      {form.updated_at && (
        <p className="text-center text-[11.5px] text-slate-400">
          Обновлено {formatDateShort(form.updated_at)}
        </p>
      )}
    </div>
  )
}
