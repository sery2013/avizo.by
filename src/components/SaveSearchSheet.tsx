import { useEffect, useState } from 'react'
import { Bell, BellRing, Loader2, Send } from 'lucide-react'
import { Sheet } from './ui/Sheet'
import { ALL_CITIES, categoryLabel, cityIn } from '../lib/constants'
import { createSavedSearch, fetchTelegramLink } from '../lib/savedSearches'
import { errorMessage } from '../lib/queries'
import type { FeedFilters, ItemType, TabKey } from '../lib/types'
import { useToast } from '../hooks/useToast'

function kindOf(tab: TabKey): ItemType {
  if (tab === 'masters' || tab === 'services') return 'service'
  if (tab === 'deals') return 'deal'
  return 'apartment'
}

function defaultTitle(tab: TabKey, city: string, filters: FeedFilters): string {
  const base =
    tab === 'home'
      ? filters.rooms.length === 1
        ? `${filters.rooms[0]}-комнатная квартира`
        : 'Квартира'
      : filters.category
        ? categoryLabel(tab, filters.category)
        : tab === 'masters'
          ? 'Мастер'
          : tab === 'services'
            ? 'Услуга'
            : 'Акция'
  const where = city && city !== ALL_CITIES ? ` в ${cityIn(city)}` : ''
  const price = filters.priceMax ? ` до ${filters.priceMax} BYN` : ''
  return `${base}${where}${price}`
}

export function SaveSearchSheet({
  open,
  onClose,
  tab,
  city,
  filters,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  tab: TabKey
  city: string
  filters: FeedFilters
  onSaved?: () => void
}) {
  const { show } = useToast()
  const [title, setTitle] = useState('')
  const [notifySite, setNotifySite] = useState(true)
  const [notifyTelegram, setNotifyTelegram] = useState(false)
  const [telegramLinked, setTelegramLinked] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(defaultTitle(tab, city, filters))
    setNotifySite(true)
    setNotifyTelegram(false)
    setBusy(false)
    fetchTelegramLink()
      .then((link) => setTelegramLinked(Boolean(link.chatId)))
      .catch(() => setTelegramLinked(false))
  }, [open, tab, city, filters])

  const save = async () => {
    setBusy(true)
    try {
      await createSavedSearch({
        title: title.trim() || defaultTitle(tab, city, filters),
        kind: kindOf(tab),
        city: city && city !== ALL_CITIES ? city : null,
        rooms: filters.rooms.length === 1 ? filters.rooms[0] : null,
        priceMin: filters.priceMin ? Number(filters.priceMin) : null,
        priceMax: filters.priceMax ? Number(filters.priceMax) : null,
        category: filters.category || null,
        query: filters.q.trim() || null,
        notifySite,
        notifyTelegram: telegramLinked ? notifyTelegram : false,
      })
      show('Подборка сохранена', 'success')
      onSaved?.()
      onClose()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Следить за поиском"
      subtitle="Пришлём, когда появится подходящее объявление"
    >
      <div className="px-5 pb-5">
        <label className="block text-[12px] font-semibold text-slate-500">Название подборки</label>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={120}
          className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-[14px] text-slate-800 outline-none focus:border-brand-400"
        />

        <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-slate-500">
          {city && city !== ALL_CITIES ? `Город: ${city}` : 'Город: вся Беларусь'}
          {filters.rooms.length ? ` · Комнат: ${filters.rooms.join(', ')}` : ''}
          {filters.priceMin ? ` · от ${filters.priceMin} BYN` : ''}
          {filters.priceMax ? ` · до ${filters.priceMax} BYN` : ''}
          {filters.category ? ` · ${categoryLabel(tab, filters.category)}` : ''}
          {filters.q ? ` · «${filters.q}»` : ''}
        </p>

        <button
          type="button"
          onClick={() => setNotifySite((value) => !value)}
          className="mt-3 flex w-full items-center gap-3 rounded-xl bg-white px-3.5 py-3 text-left ring-1 ring-slate-200"
        >
          <span className={`grid h-9 w-9 place-items-center rounded-lg ${notifySite ? 'bg-brand-50 text-brand-600' : 'bg-slate-100 text-slate-400'}`}>
            <Bell size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold text-slate-800">Показывать на сайте</span>
            <span className="block text-[11.5px] text-slate-500">Счётчик новых объявлений в профиле</span>
          </span>
          <Toggle checked={notifySite} />
        </button>

        <button
          type="button"
          disabled={!telegramLinked}
          onClick={() => setNotifyTelegram((value) => !value)}
          className="mt-2 flex w-full items-center gap-3 rounded-xl bg-white px-3.5 py-3 text-left ring-1 ring-slate-200 disabled:opacity-60"
        >
          <span className={`grid h-9 w-9 place-items-center rounded-lg ${notifyTelegram ? 'bg-sky-50 text-sky-600' : 'bg-slate-100 text-slate-400'}`}>
            <Send size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold text-slate-800">Присылать в Telegram</span>
            <span className="block text-[11.5px] text-slate-500">
              {telegramLinked === null
                ? 'Проверяем привязку…'
                : telegramLinked
                  ? 'Сообщение придёт в чат с ботом'
                  : 'Сначала привяжите Telegram в профиле'}
            </span>
          </span>
          <Toggle checked={notifyTelegram && Boolean(telegramLinked)} />
        </button>

        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="btn-primary mt-4 flex w-full items-center justify-center gap-2 py-3 text-[14px] disabled:opacity-60"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}
          {busy ? 'Сохраняем…' : 'Сохранить подборку'}
        </button>
      </div>
    </Sheet>
  )
}

function Toggle({ checked }: { checked: boolean }) {
  return (
    <span
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-brand-600' : 'bg-slate-200'}`}
      aria-hidden="true"
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${checked ? 'left-[22px]' : 'left-0.5'}`}
      />
    </span>
  )
}
