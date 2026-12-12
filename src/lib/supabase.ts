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

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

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
        flowType: 'pkce',
      },
    })
  }
  return client
}

/** Абсолютный URL приложения с учётом basePath GitHub Pages (для OAuth redirect). */
export function appRedirectUrl(): string {
  const base = APP_BASE.endsWith('/') ? APP_BASE : `${APP_BASE}/`
  return new URL(base, window.location.origin).toString()
}

export const STORAGE_BUCKET = 'listings'
