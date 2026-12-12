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
