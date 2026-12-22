import { getSupabase } from './supabase'
import type { ItemType } from './types'

export type RequestStatus = 'new' | 'read' | 'replied' | 'closed'

export interface ListingRequest {
  id: string
  listing_kind: ItemType
  listing_id: string
  listing_title: string | null
  owner_id: string
  author_id: string | null
  name: string
  phone: string
  need: string | null
  address: string | null
  when_text: string | null
  comment: string | null
  status: RequestStatus
  created_at: string
  read_at: string | null
}

export interface RequestInput {
  kind: ItemType
  id: string
  name: string
  phone: string
  need?: string | null
  address?: string | null
  when?: string | null
  comment?: string | null
}

export async function submitListingRequest(input: RequestInput): Promise<{ requestId: string; messageId: string | null }> {
  const sb = getSupabase()
  const { data, error } = await sb.rpc('submit_listing_request', {
    p_kind: input.kind,
    p_id: input.id,
    p_name: input.name,
    p_phone: input.phone,
    p_need: input.need || null,
    p_address: input.address || null,
    p_when: input.when || null,
    p_comment: input.comment || null,
  })
  if (error) throw error
  const row = (Array.isArray(data) ? data[0] : data) as { created_request?: string; created_message?: string } | null
  const messageId = row?.created_message ?? null
  if (messageId) {
    void sb.functions
      .invoke('push-send', { body: { messageId } })
      .catch((pushError: unknown) => console.warn('push:', pushError))
  }
  return { requestId: row?.created_request ?? '', messageId }
}

export async function fetchRequests(ids: string[]): Promise<Record<string, ListingRequest>> {
  const unique = Array.from(new Set(ids.filter(Boolean)))
  if (!unique.length) return {}
  const sb = getSupabase()
  const { data, error } = await sb.from('listing_requests').select('*').in('id', unique)
  if (error) return {}
  const map: Record<string, ListingRequest> = {}
  for (const row of (data ?? []) as ListingRequest[]) map[row.id] = row
  return map
}

export async function setRequestStatus(id: string, status: RequestStatus): Promise<void> {
  const sb = getSupabase()
  const { error } = await sb
    .from('listing_requests')
    .update(status === 'read' ? { status, read_at: new Date().toISOString() } : { status })
    .eq('id', id)
  if (error) throw error
}

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  new: 'новая',
  read: 'прочитана',
  replied: 'в работе',
  closed: 'закрыта',
}
