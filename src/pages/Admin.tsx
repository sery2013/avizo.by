import { Component, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { cn } from '../lib/utils'

import { type AdminTab, ADMIN_TAB_GROUPS } from './admin/shared'
import { AdsAdmin } from './admin/AdsAdmin'
import { AiSettingsAdmin } from './admin/AiSettingsAdmin'
import { AuthAdmin } from './admin/AuthAdmin'
import { ContentAdmin } from './admin/ContentAdmin'
import { IntegrationsAdmin } from './admin/IntegrationsAdmin'
import { ModerationAdmin } from './admin/ModerationAdmin'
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
          <p className="text-[14px] font-bold text-slate-900">Раздел не открылся</p>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            Обновите страницу. Если ошибка повторяется, напишите нам, посмотрим, что случилось.
          </p>
        </div>
      )
    }
    return this.props.children
  }
}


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
                    'flex-1 rounded-xl px-2 py-2 text-[12px] font-semibold transition',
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
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold transition',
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

      <div className="mt-3.5 pb-2">
        <TabBoundary key={tab}>
          {tab === 'ads' && <AdsAdmin />}
          {tab === 'content' && <ContentAdmin />}
          {tab === 'stats' && <StatsAdmin />}
          {tab === 'reports' && <ReportsAdmin />}
          {tab === 'moderation' && <ModerationAdmin />}
          {tab === 'ai' && <AiSettingsAdmin />}
          {tab === 'notify' && <NotificationsAdmin />}
          {tab === 'parser' && <ParserAdmin />}
          {tab === 'docs' && <DocsAdmin />}
          {tab === 'maintenance' && <MaintenanceAdmin />}
          {tab === 'footer' && <SettingsAdmin />}
          {tab === 'integrations' && <IntegrationsAdmin />}
          {tab === 'auth' && <AuthAdmin />}
        </TabBoundary>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Интеграции: Telegram-канал и Яндекс.Метрика
// ---------------------------------------------------------------------------
