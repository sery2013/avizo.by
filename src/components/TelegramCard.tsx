import { useEffect, useState } from 'react'
import { Loader2, Send } from 'lucide-react'
import { getSupabase, isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/supabase'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { cn } from '../lib/utils'

interface TelegramState {
  chatId: string | null
  username: string | null
  searches: boolean
  messages: boolean
}

const DEFAULT_STATE: TelegramState = { chatId: null, username: null, searches: true, messages: true }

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

export function TelegramCard() {
  const { settings } = useSiteSettings()
  const bot = (settings?.telegram_bot || '').trim()
  const [state, setState] = useState<TelegramState>(DEFAULT_STATE)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let active = true
    const load = async () => {
      const client = getSupabase()
      const { data: session } = await client.auth.getSession()
      const userId = session.session?.user.id
      if (!userId) return
      const { data } = await client
        .from('profiles')
        .select('telegram_chat_id, telegram_username, telegram_searches, telegram_messages')
        .eq('id', userId)
        .maybeSingle()
      if (!active || !data) return
      setState({
        chatId: data.telegram_chat_id ? String(data.telegram_chat_id) : null,
        username: data.telegram_username ?? null,
        searches: data.telegram_searches !== false,
        messages: data.telegram_messages !== false,
      })
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const connect = async () => {
    if (!bot) {
      setNote({ text: 'Бот не настроен в админке', tone: 'error' })
      return
    }
    setBusy(true)
    setNote(null)
    try {
      const client = getSupabase()
      const { data: session } = await client.auth.getSession()
      const token = session.session?.access_token
      if (!token) throw new Error('Войдите в аккаунт')
      const response = await fetch(`${SUPABASE_URL}/functions/v1/telegram-link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
        body: '{}',
      })
      const payload = (await response.json().catch(() => ({}))) as { token?: string; error?: string }
      if (!response.ok || !payload.token) throw new Error(payload.error || 'Не получилось создать ссылку')
      window.open(`https://t.me/${bot}?start=${payload.token}`, '_blank', 'noopener')
      setNote({
        text: 'Откройте Telegram, нажмите «Старт» в боте и вернитесь сюда, страница обновится',
        tone: 'ok',
      })
    } catch (error) {
      setNote({ text: error instanceof Error ? error.message : 'Не получилось', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const save = async (patch: Partial<Pick<TelegramState, 'searches' | 'messages'>>) => {
    setBusy(true)
    setNote(null)
    try {
      const client = getSupabase()
      const { data: session } = await client.auth.getSession()
      const userId = session.session?.user.id
      if (!userId) throw new Error('Войдите в аккаунт')
      const payload: Record<string, boolean> = {}
      if (patch.searches !== undefined) payload.telegram_searches = patch.searches
      if (patch.messages !== undefined) payload.telegram_messages = patch.messages
      const { error } = await client.from('profiles').update(payload).eq('id', userId)
      if (error) throw new Error(error.message)
      setState((previous) => ({ ...previous, ...patch }))
    } catch (error) {
      setNote({ text: error instanceof Error ? error.message : 'Не получилось', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-slate-900/5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#229ED9]/10 text-[#229ED9]">
          <Send size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-slate-900">Уведомления в Telegram</p>
          <p className="mt-0.5 text-[13.5px] leading-relaxed text-slate-500">
            {state.chatId
              ? `Подключён${state.username ? ` · @${state.username}` : ''}. Работает и в приложении, где нет пушей.`
              : 'Новые объявления по подпискам и сообщения придут в Telegram — даже когда сайт закрыт.'}
          </p>
        </div>
        {!state.chatId && (
          <button
            type="button"
            onClick={() => void connect()}
            disabled={busy}
            className="shrink-0 rounded-lg bg-[#229ED9] px-3 py-1.5 text-[14px] font-semibold text-white disabled:opacity-50"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : 'Подключить'}
          </button>
        )}
      </div>

      {state.chatId && (
        <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100 pt-1">
          <div className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-medium text-slate-800">Новые объявления по моим подпискам</p>
              <p className="text-[12.5px] text-slate-400">раз в день, если появилось что-то новое</p>
            </div>
            <Switch checked={state.searches} disabled={busy} onChange={(next) => void save({ searches: next })} />
          </div>
          <div className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-medium text-slate-800">Сообщения в переписке</p>
              <p className="text-[12.5px] text-slate-400">приходят сразу</p>
            </div>
            <Switch checked={state.messages} disabled={busy} onChange={(next) => void save({ messages: next })} />
          </div>
        </div>
      )}

      {note && (
        <p className={cn('mt-2 text-[13px]', note.tone === 'ok' ? 'text-emerald-600' : 'text-rose-600')}>
          {note.text}
        </p>
      )}
    </section>
  )
}
