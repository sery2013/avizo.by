import { getSupabase } from './supabase'

export type MessageKind = 'apartment' | 'service' | 'deal'

export interface Message {
  id: string
  listing_kind: MessageKind
  listing_id: string
  listing_title: string | null
  to_user: string
  from_user: string
  from_name: string | null
  from_contact: string | null
  body: string
  created_at: string
  read_at: string | null
}

export async function sendMessage(input: {
  kind: MessageKind
  id: string
  title: string
  toUser: string
  body: string
  fromName?: string | null
  fromContact?: string | null
}): Promise<{ error: string | null }> {
  const client = getSupabase()
  const { data: userData } = await client.auth.getUser()
  const user = userData.user
  if (!user) return { error: 'auth' }
  const { error } = await client.from('messages').insert({
    listing_kind: input.kind,
    listing_id: input.id,
    listing_title: input.title,
    to_user: input.toUser,
    from_user: user.id,
    from_name: input.fromName || null,
    from_contact: input.fromContact || null,
    body: input.body.trim().slice(0, 2000),
  })
  return { error: error ? error.message : null }
}

export async function fetchMessages(): Promise<Message[]> {
  const client = getSupabase()
  const { data, error } = await client
    .from('messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  return (data || []) as Message[]
}

export async function markRead(ids: string[]): Promise<void> {
  if (!ids.length) return
  const client = getSupabase()
  await client
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .in('id', ids)
}

export async function fetchPresence(ids: string[]): Promise<Record<string, string | null>> {
  const unique = Array.from(new Set(ids.filter(Boolean)))
  if (!unique.length) return {}
  const client = getSupabase()
  const { data, error } = await client.rpc('get_presence', { ids: unique })
  if (error || !data) return {}
  const map: Record<string, string | null> = {}
  for (const row of data as Array<{ id: string; last_seen_at: string | null }>) {
    map[row.id] = row.last_seen_at
  }
  return map
}

export function presenceLabel(lastSeen: string | null | undefined): { online: boolean; text: string } {
  if (!lastSeen) return { online: false, text: 'был(а) давно' }
  const diff = Date.now() - new Date(lastSeen).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 5) return { online: true, text: 'в сети' }
  if (minutes < 60) return { online: false, text: `был(а) ${minutes} мин назад` }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { online: false, text: `был(а) ${hours} ч назад` }
  const days = Math.floor(hours / 24)
  if (days === 1) return { online: false, text: 'был(а) вчера' }
  if (days < 30) return { online: false, text: `был(а) ${days} дн назад` }
  return { online: false, text: 'был(а) давно' }
}
