import { Component, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, KeyRound, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { adminGuardStatus, checkAdminCode, sendAdminCode } from '../lib/adminGuard'
import { cn } from '../lib/utils'

import { type AdminTab, ADMIN_TAB_GROUPS } from './admin/shared'
import { AdsAdmin } from './admin/AdsAdmin'
import { AiSettingsAdmin } from './admin/AiSettingsAdmin'
import { AuthAdmin } from './admin/AuthAdmin'
import { ContentAdmin } from './admin/ContentAdmin'
import { IntegrationsAdmin } from './admin/IntegrationsAdmin'
import { MailAdmin } from './admin/MailAdmin'
import { ModerationAdmin } from './admin/ModerationAdmin'
import { SourceCheckAdmin } from './admin/SourceCheckAdmin'
import { NotificationsAdmin } from './admin/NotificationsAdmin'
import { ParserAdmin } from './admin/ParserAdmin'
import { ReportsAdmin } from './admin/ReportsAdmin'
import { DocsAdmin } from './admin/DocsAdmin'
import { MaintenanceAdmin } from './admin/MaintenanceAdmin'
import { SettingsAdmin } from './admin/SettingsAdmin'
import { StatsAdmin } from './admin/StatsAdmin'

class TabBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="card p-4">
          <p className="text-[16px] font-bold text-slate-900">Раздел не открылся</p>
          <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
            Обновите страницу. Если ошибка повторяется, напишите нам, посмотрим, что случилось.
          </p>
        </div>
      )
    }
    return this.props.children
  }
}


const GUARD_CACHE_PREFIX = 'avizo.adminGuard.'
const GUARD_CACHE_TTL = 60 * 60 * 1000

function readGuardCache(userId: string): 'telegram' | 'none' | null {
  try {
    const raw = sessionStorage.getItem(GUARD_CACHE_PREFIX + userId)
    if (!raw) return null
    const value = JSON.parse(raw) as { at?: number; channel?: string }
    if (!value || typeof value.at !== 'number' || Date.now() - value.at > GUARD_CACHE_TTL) return null
    return value.channel === 'none' ? 'none' : 'telegram'
  } catch {
    return null
  }
}

function writeGuardCache(userId: string, channel: 'telegram' | 'none') {
  try {
    sessionStorage.setItem(GUARD_CACHE_PREFIX + userId, JSON.stringify({ at: Date.now(), channel }))
  } catch {
    // приватный режим: обойдёмся без кэша
  }
}

function clearGuardCache(userId: string) {
  try {
    sessionStorage.removeItem(GUARD_CACHE_PREFIX + userId)
  } catch {
    // ничего страшного
  }
}

/** Код подтверждения при входе с нового IP. Проверка дублируется в базе. */
function AdminGate({ channel, onVerified }: { channel: 'telegram' | 'none'; onVerified: () => void }) {
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const send = async () => {
    setBusy(true)
    setNote('')
    try {
      await sendAdminCode()
      setSent(true)
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Не удалось отправить код')
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    setBusy(true)
    setNote('')
    try {
      await checkAdminCode(code)
      onVerified()
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Код не подошёл')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[420px] px-4 py-14">
      <div className="card p-5 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
          <KeyRound size={26} />
        </div>
        <h1 className="mt-3 text-[19px] font-bold text-slate-900">Подтвердите вход</h1>
        <p className="mt-1.5 text-[15px] leading-relaxed text-slate-500">
          Вы заходите в админку с нового IP. Отправим код на подтверждение.
        </p>

        {channel === 'none' ? (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-[14.5px] text-amber-800">
            Привяжите Телеграм в профиле, чтобы получать код подтверждения.
          </p>
        ) : (
          <>
            <button type="button" onClick={() => void send()} disabled={busy} className="btn-primary mx-auto mt-4 px-5">
              {busy ? 'Отправляем…' : sent ? 'Отправить ещё раз' : 'Отправить код в Телеграм'}
            </button>
            {sent && (
              <>
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-center text-[22px] font-bold tracking-[.3em] text-slate-800 outline-none focus:border-brand-400"
                />
                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={busy || code.length !== 6}
                  className="btn-primary mx-auto mt-2 w-full justify-center"
                >
                  Войти
                </button>
              </>
            )}
          </>
        )}

        {note && <p className="mt-2 text-[14.5px] text-rose-600">{note}</p>}
      </div>
    </div>
  )
}

export function AdminPage() {
  const navigate = useNavigate()
  const { user, isAdmin, loading } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const userId = user?.id ?? ''
  const [tab, setTabState] = useState<AdminTab>(() => {
    const fromUrl = searchParams.get('tab')
    const known = ADMIN_TAB_GROUPS.some((group) => group.items.some((item) => item.key === fromUrl))
    return known ? (fromUrl as AdminTab) : 'ads'
  })
  const [guard, setGuard] = useState<'checking' | 'ok' | 'code' | 'error'>(() =>
    userId && readGuardCache(userId) ? 'ok' : 'checking',
  )
  const [guardNote, setGuardNote] = useState('')
  const [channel, setChannel] = useState<'telegram' | 'none'>(() =>
    (userId ? readGuardCache(userId) : null) ?? 'telegram',
  )
  const guardCheckedFor = useRef<string | null>(null)

  const setTab = (next: AdminTab) => {
    setTabState(next)
    const params = new URLSearchParams(searchParams)
    params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  // Админка подгружается частями, поэтому браузер не должен восстанавливать
  // прокрутку сам: иначе он прыгает на старое место уже после загрузки данных.
  useEffect(() => {
    if (!('scrollRestoration' in history)) return
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    window.scrollTo({ top: 0 })
    return () => {
      history.scrollRestoration = previous
    }
  }, [])

  useEffect(() => {
    if (!userId || !isAdmin) return
    // Повторная проверка при обновлении токена не нужна: она подменяла панель заглушкой.
    if (guardCheckedFor.current === userId) return
    guardCheckedFor.current = userId
    // Недавно проверялись в этой вкладке: показываем панель сразу, проверку делаем в фоне.
    const cached = readGuardCache(userId)
    if (cached) {
      setChannel(cached)
      setGuard((prev) => (prev === 'checking' ? 'ok' : prev))
    }
    let alive = true
    adminGuardStatus()
      .then((status) => {
        if (!alive) return
        const nextChannel = status.channel ?? 'telegram'
        setChannel(nextChannel)
        if (status.needs_code) {
          clearGuardCache(userId)
          setGuard('code')
          return
        }
        writeGuardCache(userId, nextChannel)
        setGuard('ok')
      })
      .catch((error) => {
        if (!alive) return
        guardCheckedFor.current = null
        setGuardNote(error instanceof Error ? error.message : 'Не удалось проверить вход')
        setGuard((prev) => (prev === 'ok' ? prev : 'error'))
      })
    return () => {
      alive = false
    }
  }, [userId, isAdmin])

  if (loading) {
    return (
      <div className="grid min-h-[70vh] place-items-center text-slate-400">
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
        <h1 className="mt-4 text-[20px] font-bold text-slate-900">Доступ только для администратора</h1>
        <p className="mx-auto mt-1.5 max-w-[300px] text-[15px] leading-relaxed text-slate-500">
          Войдите под аккаунтом администратора. Флаг <code className="rounded bg-slate-100 px-1">is_admin</code> выдаётся
          в таблице profiles.
        </p>
        <button type="button" onClick={() => navigate('/profile')} className="btn-primary mx-auto mt-5 px-5">
          Перейти в профиль
        </button>
      </div>
    )
  }

  if (guard === 'checking') {
    return (
      <div className="grid min-h-[70vh] place-items-center text-slate-400">
        <Loader2 size={24} className="animate-spin" />
      </div>
    )
  }

  if (guard === 'code') {
    return (
      <AdminGate
        channel={channel}
        onVerified={() => {
          if (userId) writeGuardCache(userId, channel)
          setGuard('ok')
        }}
      />
    )
  }

  if (guard === 'error') {
    return (
      <div className="mx-auto w-full max-w-[420px] px-4 py-14 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-500">
          <ShieldAlert size={26} />
        </div>
        <h1 className="mt-3 text-[19px] font-bold text-slate-900">Не удалось проверить вход</h1>
        <p className="mt-1.5 text-[15px] text-slate-500">{guardNote}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-primary mx-auto mt-4 px-5">
          Повторить
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1170px] px-4 pt-3 lg:px-6">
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
          <h1 className="text-[20px] font-extrabold leading-tight tracking-tight text-slate-900">Админ-панель</h1>
          <p className="text-[13.5px] text-slate-500">Avizo BY · управление сервисом</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-[12.5px] font-semibold text-white">
          <ShieldCheck size={12} />
          admin
        </span>
      </div>

      {(() => {
        const activeGroup = Math.max(
          0,
          ADMIN_TAB_GROUPS.findIndex((group) => group.items.some((item) => item.key === tab)),
        )
        return (
          <>
            <div className="mt-3 flex rounded-2xl bg-slate-100 p-1">
              {ADMIN_TAB_GROUPS.map((group, index) => (
                <button
                  key={group.title}
                  type="button"
                  onClick={() => setTab(group.items[0].key)}
                  aria-current={index === activeGroup ? 'true' : undefined}
                  title={group.title}
                  className={cn(
                    'flex-1 rounded-xl px-2 py-2 text-[14px] font-semibold transition',
                    index === activeGroup
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  {group.short}
                </button>
              ))}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {ADMIN_TAB_GROUPS[activeGroup].items.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  aria-current={tab === key ? 'page' : undefined}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-semibold transition',
                    tab === key
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900',
                  )}
                >
                  <Icon size={14} className="shrink-0" />
                  {label}
                </button>
              ))}
            </div>
          </>
        )
      })()}

      <div className="mt-3.5 min-h-[70vh] pb-2">
        <TabBoundary key={tab}>
          {tab === 'ads' && <AdsAdmin />}
          {tab === 'content' && <ContentAdmin />}
          {tab === 'stats' && <StatsAdmin />}
          {tab === 'reports' && <ReportsAdmin />}
          {tab === 'moderation' && <ModerationAdmin />}
          {tab === 'expiry' && <SourceCheckAdmin />}
          {tab === 'ai' && <AiSettingsAdmin />}
          {tab === 'notify' && <NotificationsAdmin />}
          {tab === 'parser' && <ParserAdmin />}
          {tab === 'docs' && <DocsAdmin />}
          {tab === 'maintenance' && <MaintenanceAdmin />}
          {tab === 'footer' && <SettingsAdmin />}
          {tab === 'integrations' && <IntegrationsAdmin />}
          {tab === 'mail' && <MailAdmin />}
          {tab === 'auth' && <AuthAdmin />}
        </TabBoundary>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Интеграции: Telegram-канал и Яндекс.Метрика
// ---------------------------------------------------------------------------
