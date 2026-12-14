import { SUPABASE_ANON_KEY, SUPABASE_URL, getSupabase } from './supabase'

export interface VerifyStatus {
  telegram_linked: boolean
  phone_verified: boolean
  phone: string | null
}

export interface SendCodeResult {
  ok: boolean
  need_telegram?: boolean
  deep_link?: string
  sent?: boolean
  phone?: string
  message?: string
}

export interface PublicSeller {
  id: string
  name: string
  avatar_url: string | null
  member_since: string
  phone_verified: boolean
  telegram: string | null
  listings: number
  rating: number | null
  reviews_count: number
  cities: string[] | null
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const sb = getSupabase()
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null
  if (!token) throw new Error('Войдите в аккаунт')

  const response = await fetch(`${SUPABASE_URL}/functions/v1/phone-verify`, {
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
    throw new Error(String(payload.message ?? 'Не удалось выполнить запрос'))
  }
  return payload as T
}

export const fetchVerifyStatus = () => call<VerifyStatus>({ action: 'status' })

export const requestPhoneCode = (phone: string) => call<SendCodeResult>({ action: 'send', phone })

export const confirmPhoneCode = (phone: string, code: string) =>
  call<{ ok: boolean; phone: string }>({ action: 'check', phone, code })

export async function fetchPublicSeller(id: string): Promise<PublicSeller | null> {
  const sb = getSupabase()
  if (!sb) return null
  const { data, error } = await sb.rpc('seller_public_profile', { p_id: id })
  if (error) throw error
  return (data as PublicSeller | null) ?? null
}
