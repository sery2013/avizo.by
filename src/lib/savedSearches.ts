import { getSupabase } from './supabase'
import type { ItemType } from './types'

export interface SavedSearch {
  id: string
  user_id: string
  title: string
  kind: ItemType
  city: string | null
  rooms: number | null
  price_min: number | null
  price_max: number | null
  category: string | null
  query: string | null
  notify_site: boolean
  notify_telegram: boolean
  last_seen_at: string
  created_at: string
}

export interface SavedSearchMatch {
  item_kind: ItemType
  item_id: string
  title: string
  city: string | null
  price: number | null
  created_at: string
}

export interface SavedSearchInput {
  title: string
  kind: ItemType
  city: string | null
  rooms: number | null
  priceMin: number | null
  priceMax: number | null
  category: string | null
  query: string | null
  notifySite: boolean
  notifyTelegram: boolean
}

export async function fetchSavedSearches(): Promise<SavedSearch[]> {
  const client = getSupabase()
  const { data, error } = await client
    .from('saved_searches')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as SavedSearch[]
}

export async function createSavedSearch(input: SavedSearchInput): Promise<SavedSearch> {
  const client = getSupabase()
  const { data: userData } = await client.auth.getUser()
  const user = userData.user
  if (!user) throw new Error('auth')

  const { data, error } = await client
    .from('saved_searches')
    .insert({
      user_id: user.id,
      title: input.title,
      kind: input.kind,
      city: input.city,
      rooms: input.rooms,
      price_min: input.priceMin,
      price_max: input.priceMax,
      category: input.category,
      query: input.query,
      notify_site: input.notifySite,
      notify_telegram: input.notifyTelegram,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as SavedSearch
}

export async function updateSavedSearch(
  id: string,
  patch: Partial<Pick<SavedSearch, 'title' | 'notify_site' | 'notify_telegram' | 'last_seen_at'>>,
): Promise<void> {
  const client = getSupabase()
  const { error } = await client.from('saved_searches').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteSavedSearch(id: string): Promise<void> {
  const client = getSupabase()
  const { error } = await client.from('saved_searches').delete().eq('id', id)
  if (error) throw error
}

export async function markSavedSearchSeen(id: string): Promise<void> {
  await updateSavedSearch(id, { last_seen_at: new Date().toISOString() })
}

export async function fetchSavedSearchCounts(): Promise<Record<string, number>> {
  const client = getSupabase()
  const { data, error } = await client.rpc('saved_search_counts')
  if (error) throw error
  const counts: Record<string, number> = {}
  for (const row of (data ?? []) as { search_id: string; new_count: number }[]) {
    counts[row.search_id] = Number(row.new_count) || 0
  }
  return counts
}

export async function fetchSavedSearchMatches(id: string): Promise<SavedSearchMatch[]> {
  const client = getSupabase()
  const { data, error } = await client.rpc('saved_search_matches', { p_search: id })
  if (error) throw error
  return (data ?? []) as SavedSearchMatch[]
}

export async function fetchTelegramLink(): Promise<{ chatId: number | null; username: string | null }> {
  const client = getSupabase()
  const { data: userData } = await client.auth.getUser()
  const user = userData.user
  if (!user) return { chatId: null, username: null }
  const { data, error } = await client
    .from('profiles')
    .select('telegram_chat_id, telegram_username')
    .eq('id', user.id)
    .maybeSingle()
  if (error) throw error
  return {
    chatId: (data?.telegram_chat_id as number | null) ?? null,
    username: (data?.telegram_username as string | null) ?? null,
  }
}

/** Одноразовый код для привязки чата: бот получает его в /start и сохраняет chat_id. */
export async function createTelegramLinkToken(): Promise<string> {
  const client = getSupabase()
  const { data: userData } = await client.auth.getUser()
  const user = userData.user
  if (!user) throw new Error('auth')
  const token = crypto.randomUUID().replace(/-/g, '')
  const { error } = await client.from('telegram_link_tokens').insert({ token, user_id: user.id })
  if (error) throw error
  return token
}

export async function unlinkTelegram(): Promise<void> {
  const client = getSupabase()
  const { data: userData } = await client.auth.getUser()
  const user = userData.user
  if (!user) throw new Error('auth')
  const { error } = await client
    .from('profiles')
    .update({ telegram_chat_id: null, telegram_username: null, telegram_linked_at: null })
    .eq('id', user.id)
  if (error) throw error
}
