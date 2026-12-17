import { useEffect, useState } from 'react'
import { BarChart3, Eye, EyeOff, Loader2, Send } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { clearSiteSettingsCache } from '../../hooks/useSiteSettings'
import type { IntegrationSettings } from '../../lib/types'
import { RowSkeleton } from '../../components/ui/Skeleton'
import {
  errorMessage,
  fetchSiteSettings,
  fetchIntegrationSettings,
  saveIntegrationSettings,
  saveSiteSettings,
  sendTelegramTest,
} from '../../lib/queries'
import { cn } from '../../lib/utils'
import { Toggle } from './shared'


export function IntegrationsAdmin() {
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
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-slate-900">
          <Send size={16} className="text-brand-600" />
          Telegram-канал
        </h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Парсер сам публикует новые объявления в ваш канал. Нужен бот: напишите @BotFather в Telegram,
          команда /newbot, затем добавьте бота администратором канала.
        </p>

        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[13.5px] font-semibold text-slate-600">Токен бота</span>
            <div className="mt-1 flex items-center gap-2">
              <input
                type={tokenVisible ? 'text' : 'password'}
                value={telegram.telegram_bot_token ?? ''}
                onChange={(event) => setTelegram({ ...telegram, telegram_bot_token: event.target.value })}
                placeholder="123456789:AAH..."
                autoComplete="off"
                className="field flex-1 font-mono text-[14px]"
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
            <span className="text-[13.5px] font-semibold text-slate-600">Ключ бота для публикаций</span>
            <input
              type="password"
              value={telegram.telegram_post_token ?? ''}
              onChange={(event) => setTelegram({ ...telegram, telegram_post_token: event.target.value })}
              placeholder="Оставьте пустым, если публикует тот же бот"
              autoComplete="off"
              className="field mt-1 w-full font-mono text-[14px]"
            />
            <span className="mt-1 block text-[13px] text-slate-400">
              Нужен, когда для входа через Telegram используется один бот, а в канал пишет другой.
              Этот бот должен быть администратором канала.
            </span>
          </label>

          <label className="block">
            <span className="text-[13.5px] font-semibold text-slate-600">Канал</span>
            <input
              value={telegram.telegram_channel ?? ''}
              onChange={(event) => setTelegram({ ...telegram, telegram_channel: event.target.value })}
              placeholder="@avizo_by"
              className="field mt-1 w-full"
            />
            <span className="mt-1 block text-[13px] text-slate-400">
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

          <p className={cn('text-[13.5px] font-semibold', telegramReady ? 'text-emerald-600' : 'text-amber-600')}>
            {telegramReady
              ? telegram.telegram_posting
                ? 'Готово: автопостинг включён'
                : 'Готово: автопостинг выключен'
              : 'Не хватает токена или канала'}
          </p>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-slate-900">
          <BarChart3 size={16} className="text-brand-600" />
          Яндекс.Метрика
        </h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500">
          Номер счётчика из адреса metrika.yandex.ru/counter/<b>XXXXXXXX</b>. Счётчик начнёт работать сразу
          после сохранения, пересобирать сайт не нужно.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="min-w-[160px] flex-1">
            <span className="text-[13.5px] font-semibold text-slate-600">Номер счётчика</span>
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
          <p className="mt-2 text-[13.5px] font-semibold text-emerald-600">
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

export const EMPTY_INTEGRATION: IntegrationSettings = {
  id: 'main',
  telegram_bot_token: '',
  telegram_post_token: '',
  telegram_channel: '',
  telegram_posting: false,
  google_client_secret: '',
  yandex_client_secret: '',
  updated_at: '',
}
