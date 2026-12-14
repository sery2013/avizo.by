import { getSupabase, isSupabaseConfigured } from './supabase'

export type TrackedEvent = 'page_view' | 'listing_view' | 'contact_click' | 'contact_reveal'

const SESSION_KEY = 'citypulse_session'
let cachedSession: string | null = null

function sessionId(): string {
  if (cachedSession) return cachedSession
  try {
    const stored = window.sessionStorage.getItem(SESSION_KEY)
    if (stored) {
      cachedSession = stored
      return stored
    }
    const created =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    window.sessionStorage.setItem(SESSION_KEY, created)
    cachedSession = created
    return created
  } catch {
    cachedSession = `anon-${Date.now().toString(36)}`
    return cachedSession
  }
}

function normalizePath(path: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const clean = base && path.startsWith(base) ? path.slice(base.length) : path
  return clean.startsWith('/') ? clean : `/${clean}`
}

declare global {
  interface Window {
    ym?: ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number }
    avizoMetrikaId?: string
  }
}

/** Цели в Яндекс.Метрике повторяют внутренние события. */
function metrikaGoal(event: TrackedEvent): void {
  if (typeof window === 'undefined') return
  const counterId = window.avizoMetrikaId
  if (!counterId || !window.ym) return
  try {
    window.ym(Number(counterId), 'reachGoal', event)
  } catch {
    // счётчик не должен ломать интерфейс
  }
}

export function trackEvent(
  event: TrackedEvent,
  payload: { path?: string; kind?: string; id?: string; city?: string } = {},
): void {
  if (typeof navigator !== 'undefined' && navigator.webdriver) return
  metrikaGoal(event)
  if (!isSupabaseConfigured) return
  try {
    void getSupabase()
      .rpc('track_event', {
        p_event: event,
        p_path: normalizePath(payload.path ?? window.location.pathname),
        p_kind: payload.kind ?? null,
        p_id: payload.id ?? null,
        p_city: payload.city ?? null,
        p_session: sessionId(),
      })
      .then(
        () => undefined,
        () => undefined,
      )
  } catch {
    // аналитика не должна ломать интерфейс
  }
}
