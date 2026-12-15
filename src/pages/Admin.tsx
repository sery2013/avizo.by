import { useState } from 'react'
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

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {ADMIN_TAB_GROUPS.map((group) => (
          <div
            key={group.title}
            className="rounded-xl border border-slate-200 bg-white/70 p-1.5"
          >
            <div className="px-1.5 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              {group.title}
            </div>
            <div className="grid grid-cols-2 gap-1">
            {group.items.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-current={tab === key ? 'page' : undefined}
                className={cn(
                  'flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[12px] font-semibold transition',
                  tab === key
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                <Icon size={14} className="shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
            </div>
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
        {tab === 'docs' && <DocsAdmin />}
        {tab === 'maintenance' && <MaintenanceAdmin />}
        {tab === 'footer' && <SettingsAdmin />}
        {tab === 'integrations' && <IntegrationsAdmin />}
        {tab === 'auth' && <AuthAdmin />}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Интеграции: Telegram-канал и Яндекс.Метрика
// ---------------------------------------------------------------------------
