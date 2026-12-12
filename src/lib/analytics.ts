import { getSupabase, isSupabaseConfigured } from './supabase'

export type TrackedEvent = 'page_view' | 'listing_view' | 'contact_click'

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

export function trackEvent(
  event: TrackedEvent,
  payload: { path?: string; kind?: string; id?: string; city?: string } = {},
): void {
  if (!isSupabaseConfigured) return
  if (typeof navigator !== 'undefined' && navigator.webdriver) return
  try {
    void getSupabase()
      .rpc('track_event', {
        p_event: event,
        p_path: payload.path ?? window.location.pathname,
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
