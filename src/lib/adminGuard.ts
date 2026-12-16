import { SUPABASE_ANON_KEY, SUPABASE_URL, getSupabase } from './supabase'

export interface AdminGuardStatus {
  admin: boolean
  verified: boolean
  needs_code: boolean
  ip?: string
  channel?: 'telegram' | 'none'
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const sb = getSupabase()
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null
  if (!token) throw new Error('Войдите в аккаунт')

  const response = await fetch(`${SUPABASE_URL}/functions/v1/admin-guard`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok || payload.error) {
    throw new Error(String(payload.message ?? 'Не удалось проверить вход'))
  }
  return payload as T
}

export const adminGuardStatus = () => call<AdminGuardStatus>({ action: 'status' })

export const sendAdminCode = () => call<{ ok: boolean; sent: boolean }>({ action: 'send' })

export const checkAdminCode = (code: string) =>
  call<{ ok: boolean; verified: boolean }>({ action: 'check', code })
