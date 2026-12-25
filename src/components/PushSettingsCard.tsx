import { useEffect, useState } from 'react'
import { Bell, BellRing } from 'lucide-react'
import {
  disablePush,
  enablePush,
  isIosWithoutInstall,
  isNativeApp,
  pushState,
  pushSupported,
  readPushSettings,
  savePushSettings,
  sendTestPush,
  showLocalNotification,
  type PushSettings,
} from '../lib/push'
import { cn } from '../lib/utils'

interface Props {
  userId: string
}

function Switch({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-6 w-11 shrink-0 rounded-full transition',
        checked ? 'bg-brand-600' : 'bg-slate-200',
        disabled && 'opacity-40',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all',
          checked ? 'left-[22px]' : 'left-0.5',
        )}
      />
    </button>
  )
}

function message(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  const text = (error as { message?: string } | null)?.message
  return text || 'Не получилось'
}

const DEFAULT_SETTINGS: PushSettings = {
  enabled: false,
  searches: true,
  messages: true,
  price: true,
  expiry: true,
  deviceOn: false,
}

export function PushSettingsCard({ userId }: Props) {
  const [settings, setSettings] = useState<PushSettings>(DEFAULT_SETTINGS)
  const [loadFailed, setLoadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const nativeApp = isNativeApp()
  const supported = pushSupported() && !nativeApp
  const permission = pushState()
  const iosHint = isIosWithoutInstall()

  useEffect(() => {
    let active = true
    readPushSettings(userId)
      .then((value) => {
        if (active) setSettings(value)
      })
      .catch(() => {
        if (active) setLoadFailed(true)
      })
    return () => {
      active = false
    }
  }, [userId])

  async function toggleMain(next: boolean) {
    if (busy) return
    setBusy(true)
    setNote(null)
    try {
      if (next) {
        await enablePush(userId)
        setNote({ text: 'Готово, уведомления включены', tone: 'ok' })
      } else {
        await disablePush(userId)
        setNote({ text: 'Уведомления выключены', tone: 'ok' })
      }
      setSettings(await readPushSettings(userId))
    } catch (error) {
      setNote({ text: message(error), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function togglePart(key: 'searches' | 'messages' | 'price' | 'expiry', next: boolean) {
    const previous = settings
    setSettings({ ...previous, [key]: next })
    try {
      await savePushSettings(userId, { [key]: next })
    } catch {
      setSettings(previous)
      setNote({ text: 'Не получилось сохранить', tone: 'error' })
    }
  }

  async function localTest() {
    setBusy(true)
    setNote(null)
    try {
      await showLocalNotification()
      setNote({ text: 'Уведомление показано. Если его не видно, проверьте настройки уведомлений Windows и режим «Не беспокоить»', tone: 'ok' })
    } catch (error) {
      setNote({ text: message(error), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  async function test() {
    setBusy(true)
    setNote(null)
    try {
      await sendTestPush()
      setNote({ text: 'Проверочное уведомление отправлено', tone: 'ok' })
    } catch (error) {
      setNote({ text: message(error), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const rows: { key: 'searches' | 'messages' | 'price' | 'expiry'; title: string; hint: string }[] = [
    { key: 'searches', title: 'Новые объявления по моим поискам', hint: 'не чаще раза в день на каждый поиск' },
    { key: 'messages', title: 'Сообщения от продавцов', hint: 'приходят сразу' },
    { key: 'price', title: 'Снижение цены в избранном', hint: 'раз в день' },
    { key: 'expiry', title: 'Срок моего объявления', hint: 'за 5 дней до снятия' },
  ]

  return (
    <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600">
          {settings.enabled ? <BellRing size={16} /> : <Bell size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-slate-900">Уведомления на телефон</p>
          <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate-500">
            {settings.deviceOn
              ? 'Приходят, даже когда сайт закрыт'
              : settings.enabled
                ? 'На этом устройстве выключены, на других устройствах работают'
                : 'Новые объявления по вашим поискам, ответы и снижение цены'}
          </p>
        </div>
        <Switch checked={settings.deviceOn} disabled={busy || !supported} onChange={toggleMain} />
      </div>

      {settings.deviceOn && (
        <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100 pt-1">
          {rows.map((row) => (
            <div key={row.key} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-medium text-slate-800">{row.title}</p>
                <p className="text-[12.5px] text-slate-400">{row.hint}</p>
              </div>
              <Switch checked={settings[row.key]} onChange={(next) => void togglePart(row.key, next)} />
            </div>
          ))}
          <button
            type="button"
            onClick={() => void test()}
            disabled={busy}
            className="mt-1 w-full rounded-xl bg-slate-50 py-2.5 text-[14px] font-semibold text-brand-700 transition active:scale-[.99] disabled:opacity-50"
          >
            Прислать проверочное
          </button>
          <button
            type="button"
            onClick={() => void localTest()}
            disabled={busy}
            className="mt-1 w-full rounded-xl py-2.5 text-[13.5px] font-semibold text-slate-500 transition active:scale-[.99] disabled:opacity-50"
          >
            Не видно уведомлений? Показать без сервера
          </button>
        </div>
      )}

      {nativeApp && (
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          В приложении уведомления пока не работают: для них нужна отдельная настройка через сервисы Google. Пока
          включите их в браузере: откройте avizo.by в Chrome на телефоне, войдите в кабинет и включите там.
        </p>
      )}
      {!supported && !nativeApp && (
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          Этот браузер не поддерживает уведомления. На iPhone установите сайт на экран «Домой» и откройте его оттуда.
        </p>
      )}
      {supported && permission === 'denied' && (
        <p className="mt-2 text-[13px] leading-relaxed text-rose-600">
          Уведомления запрещены в настройках браузера. Разрешите их для avizo.by и попробуйте снова.
        </p>
      )}
      {iosHint && (
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          На iPhone: «Поделиться» - «На экран Домой», затем откройте Avizo BY с иконки.
        </p>
      )}
      {loadFailed && (
        <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
          Не удалось загрузить настройки уведомлений. Обновите страницу.
        </p>
      )}
      {note && (
        <p className={cn('mt-2 text-[13px]', note.tone === 'ok' ? 'text-emerald-600' : 'text-rose-600')}>{note.text}</p>
      )}
    </section>
  )
}
