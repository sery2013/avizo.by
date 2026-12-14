import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, BellOff, BellRing, Check, Loader2, Send, Trash2 } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { EmptyState } from '../components/ui/EmptyState'
import { useAuth } from '../hooks/useAuth'
import { useSavedSearches } from '../hooks/useSavedSearches'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { useToast } from '../hooks/useToast'
import {
  createTelegramLinkToken,
  deleteSavedSearch,
  fetchTelegramLink,
  markSavedSearchSeen,
  unlinkTelegram,
  updateSavedSearch,
  type SavedSearch,
} from '../lib/savedSearches'
import { errorMessage } from '../lib/queries'
import { REPAIR_CATEGORIES, cityIn, citySlug } from '../lib/constants'
import { plural } from '../lib/utils'

function feedPath(search: SavedSearch): string {
  const isRepair = search.category
    ? REPAIR_CATEGORIES.some((item) => item.value === search.category)
    : false
  const tab =
    search.kind === 'apartment' ? 'apartments' : search.kind === 'deal' ? 'deals' : isRepair ? 'masters' : 'services'
  const base = search.city ? `/city/${citySlug(search.city)}/${tab}` : `/${tab}`
  const params = new URLSearchParams()
  if (search.rooms) params.set('rooms', String(search.rooms))
  if (search.price_min) params.set('priceMin', String(search.price_min))
  if (search.price_max) params.set('priceMax', String(search.price_max))
  if (search.category) params.set('category', search.category)
  if (search.query) params.set('q', search.query)
  const query = params.toString()
  return query ? `${base}?${query}` : base
}

function summary(search: SavedSearch): string {
  const parts: string[] = []
  if (search.city) parts.push(cityIn(search.city))
  else parts.push('вся Беларусь')
  if (search.rooms) parts.push(`${search.rooms} комн.`)
  if (search.price_min) parts.push(`от ${search.price_min} BYN`)
  if (search.price_max) parts.push(`до ${search.price_max} BYN`)
  if (search.query) parts.push(`«${search.query}»`)
  return parts.join(' · ')
}

export function SavedSearchesPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { show } = useToast()
  const { settings } = useSiteSettings()
  const { rows, loading, reload } = useSavedSearches()
  const [telegram, setTelegram] = useState<{ chatId: number | null; username: string | null }>({
    chatId: null,
    username: null,
  })
  const [telegramBusy, setTelegramBusy] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    fetchTelegramLink()
      .then(setTelegram)
      .catch(() => undefined)
  }, [user])

  const bot = (settings?.telegram_bot || '').replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '')

  const linkTelegram = async () => {
    setTelegramBusy(true)
    try {
      const token = await createTelegramLinkToken()
      window.open(`https://t.me/${bot || 'avizo_by_login_bot'}?start=${token}`, '_blank', 'noopener')
      show('Нажмите «Start» в боте — привязка займёт до получаса', 'info')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setTelegramBusy(false)
    }
  }

  const checkTelegram = async () => {
    setTelegramBusy(true)
    try {
      const link = await fetchTelegramLink()
      setTelegram(link)
      show(link.chatId ? 'Telegram привязан' : 'Пока не привязан — нажмите Start в боте', link.chatId ? 'success' : 'info')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setTelegramBusy(false)
    }
  }

  const unlink = async () => {
    setTelegramBusy(true)
    try {
      await unlinkTelegram()
      setTelegram({ chatId: null, username: null })
      await Promise.all(rows.map((row) => updateSavedSearch(row.search.id, { notify_telegram: false })))
      show('Telegram отвязан', 'info')
      void reload()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setTelegramBusy(false)
    }
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 pt-4 lg:px-6">
        <PageHeader title="Мои подборки" subtitle="Войдите, чтобы сохранять поиски" />
        <EmptyState
          title="Нужен вход"
          description="Подборки привязаны к аккаунту — так уведомления приходят именно вам."
        />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 pt-4 lg:px-6">
      <PageHeader
        title="Мои подборки"
        subtitle={`${rows.length} ${plural(rows.length, 'подборка', 'подборки', 'подборок')}`}
      />

      <section className="card p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600">
            <Send size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold text-slate-800">Уведомления в Telegram</p>
            <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">
              {telegram.chatId
                ? `Привязан${telegram.username ? `: @${telegram.username}` : ''}. Новые объявления придут в чат с ботом.`
                : 'Подключите бота — и новые объявления по подборкам будут приходить сообщением.'}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {telegram.chatId ? (
                <>
                  <button
                    type="button"
                    onClick={() => void checkTelegram()}
                    disabled={telegramBusy}
                    className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold text-slate-600 ring-1 ring-slate-200 disabled:opacity-60"
                  >
                    {telegramBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                    Обновить
                  </button>
                  <button
                    type="button"
                    onClick={() => void unlink()}
                    disabled={telegramBusy}
                    className="rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold text-rose-500 ring-1 ring-rose-200 disabled:opacity-60"
                  >
                    Отвязать
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void linkTelegram()}
                    disabled={telegramBusy}
                    className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-2 text-[12.5px] font-semibold text-white disabled:opacity-60"
                  >
                    {telegramBusy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    Привязать Telegram
                  </button>
                  <button
                    type="button"
                    onClick={() => void checkTelegram()}
                    disabled={telegramBusy}
                    className="rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold text-slate-600 ring-1 ring-slate-200 disabled:opacity-60"
                  >
                    Я нажал Start
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="mt-3 space-y-2.5">
          <div className="skeleton h-20 rounded-2xl" />
          <div className="skeleton h-20 rounded-2xl" />
        </div>
      ) : rows.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            icon={<Bell size={28} />}
            title="Подборок пока нет"
            description="Настройте фильтры в разделе и нажмите «Следить за поиском» — пришлём, когда появится подходящее объявление."
            actionLabel="Перейти к квартирам"
            onAction={() => navigate('/apartments')}
          />
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          {rows.map(({ search, count }) => (
            <article key={search.id} className="card p-3.5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold text-slate-900">{search.title}</p>
                  <p className="mt-0.5 text-[11.5px] text-slate-500">{summary(search)}</p>
                </div>
                {count > 0 && (
                  <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] font-bold text-emerald-700">
                    +{count}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void markSavedSearchSeen(search.id)
                    navigate(feedPath(search))
                  }}
                  className="rounded-lg bg-brand-600 px-3 py-2 text-[12.5px] font-semibold text-white"
                >
                  {count > 0 ? `Показать новые (${count})` : 'Открыть поиск'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void updateSavedSearch(search.id, { notify_site: !search.notify_site }).then(reload)
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-semibold ring-1 ${
                    search.notify_site
                      ? 'bg-brand-50 text-brand-700 ring-brand-100'
                      : 'bg-white text-slate-500 ring-slate-200'
                  }`}
                >
                  {search.notify_site ? <Bell size={13} /> : <BellOff size={13} />}
                  На сайте
                </button>
                <button
                  type="button"
                  disabled={!telegram.chatId}
                  onClick={() => {
                    void updateSavedSearch(search.id, { notify_telegram: !search.notify_telegram }).then(reload)
                  }}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-semibold ring-1 disabled:opacity-50 ${
                    search.notify_telegram
                      ? 'bg-sky-50 text-sky-700 ring-sky-100'
                      : 'bg-white text-slate-500 ring-slate-200'
                  }`}
                >
                  <Send size={13} />
                  Telegram
                </button>
                {confirmId === search.id ? (
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void deleteSavedSearch(search.id).then(reload)
                        setConfirmId(null)
                      }}
                      className="rounded-lg bg-rose-600 px-2.5 py-2 text-[12px] font-semibold text-white"
                    >
                      Удалить
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="rounded-lg bg-white px-2.5 py-2 text-[12px] font-semibold text-slate-500 ring-1 ring-slate-200"
                    >
                      Отмена
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(search.id)}
                    aria-label="Удалить подборку"
                    className="ml-auto grid h-8 w-8 place-items-center rounded-lg bg-white text-slate-400 ring-1 ring-slate-200"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </article>
          ))}
          <p className="flex items-center gap-1.5 px-1 pt-1 text-[11.5px] text-slate-400">
            <BellRing size={12} />
            Счётчик обновляется каждые 1,5 минуты
          </p>
        </div>
      )}
    </div>
  )
}
