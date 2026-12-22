import { getSupabase } from './supabase'

export type MessageKind = 'apartment' | 'service' | 'deal'

export interface Message {
  id: string
  listing_kind: MessageKind
  listing_id: string
  listing_title: string | null
  to_user: string
  from_user: string | null
  from_name: string | null
  from_contact: string | null
  body: string
  created_at: string
  read_at: string | null
  is_auto?: boolean | null
  request_id?: string | null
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
  let fromName = input.fromName || null
  if (!fromName) {
    const { data: own } = await client.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
    fromName = (own?.full_name as string | null) || null
  }
  const { data: inserted, error } = await client.from('messages').insert({
    listing_kind: input.kind,
    listing_id: input.id,
    listing_title: input.title,
    to_user: input.toUser,
    from_user: user.id,
    from_name: fromName,
    from_contact: input.fromContact || null,
    body: input.body.trim().slice(0, 2000),
  }).select('id').maybeSingle()
  if (!error) {
    // Получателю push уходит сразу, а не со следующим прогоном рассылки.
    const messageId = (inserted as { id?: string } | null)?.id
    if (messageId) {
      void client.functions
        .invoke('push-send', { body: { messageId } })
        .catch((pushError: unknown) => console.warn('push:', pushError))
    }
    // Автоответ автора объявления создаёт функция на сервере; ждём её,
    // чтобы он появился в переписке сразу после отправки.
    const { error: replyError } = await client.rpc('send_auto_reply', {
      p_kind: input.kind,
      p_id: input.id,
      p_to: input.toUser,
    })
    if (replyError) console.warn('auto reply:', replyError.message)
  }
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

export interface PeerInfo {
  name: string | null
  avatarUrl: string | null
  lastSeen: string | null
  verified: boolean
}

/** Заявка без регистрации не имеет автора, поэтому её переписка адресуется так. */
export const GUEST_PREFIX = 'guest-'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isGuestPeer(peerId: string): boolean {
  return peerId.startsWith(GUEST_PREFIX)
}

export function peerIdFor(message: Message, me: string): string {
  if (message.from_user === me) return message.to_user
  return message.from_user ?? `${GUEST_PREFIX}${message.request_id ?? message.id}`
}

export async function fetchPeerInfo(ids: string[]): Promise<Record<string, PeerInfo>> {
  const unique = Array.from(new Set(ids.filter((id) => id && UUID_RE.test(id))))
  if (!unique.length) return {}
  const client = getSupabase()
  const [info, flags] = await Promise.all([
    client.rpc('get_peer_info', { ids: unique }),
    client.rpc('verified_sellers', { p_ids: unique }),
  ])
  if (info.error || !info.data) return {}
  const verified = new Set(
    ((flags.data ?? []) as Array<{ id: string; phone_verified: boolean }>)
      .filter((row) => row.phone_verified)
      .map((row) => row.id),
  )
  const map: Record<string, PeerInfo> = {}
  for (const row of info.data as Array<{ id: string; full_name: string | null; avatar_url: string | null; last_seen_at: string | null }>) {
    map[row.id] = {
      name: row.full_name,
      avatarUrl: row.avatar_url,
      lastSeen: row.last_seen_at,
      verified: verified.has(row.id),
    }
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

export interface MessageThread {
  key: string
  kind: MessageKind
  listingId: string
  listingTitle: string | null
  peerId: string
  peerName: string | null
  last: Message
  count: number
  unread: number
}

export function threadKey(message: Message, me: string): string {
  return `${message.listing_kind}:${message.listing_id}:${peerIdFor(message, me)}`
}

export function groupThreads(messages: Message[], me: string): MessageThread[] {
  const map = new Map<string, MessageThread>()
  for (const message of messages) {
    const key = threadKey(message, me)
    const peerId = peerIdFor(message, me)
    const existing = map.get(key)
    if (!existing) {
      map.set(key, {
        key,
        kind: message.listing_kind,
        listingId: message.listing_id,
        listingTitle: message.listing_title,
        peerId,
        peerName: message.from_user === me ? null : message.from_name,
        last: message,
        count: 1,
        unread: message.to_user === me && !message.read_at ? 1 : 0,
      })
      continue
    }
    existing.count += 1
    if (message.to_user === me && !message.read_at) existing.unread += 1
    if (new Date(message.created_at).getTime() > new Date(existing.last.created_at).getTime()) {
      existing.last = message
      existing.listingTitle = message.listing_title ?? existing.listingTitle
    }
    if (message.from_user !== me && message.from_name) existing.peerName = message.from_name
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.last.created_at).getTime() - new Date(a.last.created_at).getTime(),
  )
}

export async function fetchThread(
  kind: MessageKind,
  listingId: string,
  peerId: string,
): Promise<Message[]> {
  const client = getSupabase()
  if (isGuestPeer(peerId)) {
    const { data, error } = await client.rpc('guest_message_thread', {
      p_request: peerId.slice(GUEST_PREFIX.length),
    })
    if (error) throw error
    return (data ?? []) as Message[]
  }
  const { data, error } = await client.rpc('message_thread', {
    p_kind: kind,
    p_listing: listingId,
    p_peer: peerId,
  })
  if (error) throw error
  return (data ?? []) as Message[]
}

export async function markThreadRead(kind: MessageKind, listingId: string, peerId: string): Promise<void> {
  const client = getSupabase()
  const { data: userData } = await client.auth.getUser()
  if (!userData.user) return
  let query = client
    .from('messages')
    .update({ read_at: new Date().toISOString() })
    .eq('listing_kind', kind)
    .eq('listing_id', listingId)
    .eq('to_user', userData.user.id)
    .is('read_at', null)
  query = isGuestPeer(peerId)
    ? query.eq('request_id', peerId.slice(GUEST_PREFIX.length))
    : query.eq('from_user', peerId)
  await query
}

export async function unreadCount(): Promise<number> {
  const client = getSupabase()
  const { data: userData } = await client.auth.getUser()
  if (!userData.user) return 0
  const { count, error } = await client
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .eq('to_user', userData.user.id)
    .is('read_at', null)
  if (error) return 0
  return count ?? 0
}
