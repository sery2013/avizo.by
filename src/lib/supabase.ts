import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const env = import.meta.env

export const SUPABASE_URL: string = (env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').trim()
export const SUPABASE_ANON_KEY: string = (
  env.VITE_SUPABASE_ANON_KEY ||
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  ''
).trim()

export const ADMIN_EMAIL: string = (env.VITE_ADMIN_EMAIL || env.NEXT_PUBLIC_ADMIN_EMAIL || '')
  .trim()
  .toLowerCase()

// Имя бота из @BotFather: включает кнопку «Войти через Telegram».
export const TELEGRAM_BOT: string = (env.VITE_TELEGRAM_BOT || '').trim()

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

export async function getEnabledAuthProviders(): Promise<string[]> {
  if (!isSupabaseConfigured) return []
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    })
    if (!res.ok) return []
    const data = (await res.json()) as { external?: Record<string, boolean> }
    return Object.entries(data.external ?? {})
      .filter(([, enabled]) => enabled)
      .map(([name]) => name)
  } catch {
    return []
  }
}

export const APP_BASE: string = import.meta.env.BASE_URL || '/'

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase не настроен: заполните VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY')
  }
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // implicit: ссылки из письма работают и на другом устройстве (pkce требует тот же браузер)
        flowType: 'implicit',
      },
    })
  }
  return client
}

/** Абсолютный URL приложения с учётом basePath GitHub Pages (для OAuth redirect). */
export function yandexAuthStartUrl(redirectTo: string): string {
  const url = new URL(`${SUPABASE_URL}/functions/v1/yandex-auth`)
  url.searchParams.set('start', '1')
  url.searchParams.set('redirect_to', redirectTo)
  return url.toString()
}

export function appRedirectUrl(): string {
  const base = APP_BASE.endsWith('/') ? APP_BASE : `${APP_BASE}/`
  return new URL(base, window.location.origin).toString()
}

export const STORAGE_BUCKET = 'listings'
export const AVATARS_BUCKET = 'avatars'
