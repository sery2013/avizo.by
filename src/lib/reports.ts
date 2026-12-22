import { getSupabase } from './supabase'
import { compressImage } from './utils'
import type {
  AppNotification,
  Report,
  ReportAudience,
  ReportCase,
  ReportMessage,
  ReportStatus,
  ReportSubjectStats,
  ReportTemplate,
} from './types'

export const REPORTS_EVENT = 'avizo:reports'

export const REPORT_REASONS: Record<string, string> = {
  scam: 'Мошенничество',
  wrong_data: 'Неверные данные',
  spam: 'Спам или дубль',
  no_answer: 'Автор не отвечает',
  other: 'Другое',
}

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  new: 'Новая',
  in_progress: 'Нужны доказательства',
  resolved: 'Нарушение подтверждено',
  rejected: 'Отклонена',
}

export const REPORT_STATUS_TONE: Record<ReportStatus, string> = {
  new: 'bg-sky-50 text-sky-700 ring-1 ring-sky-600/15',
  in_progress: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/15',
  resolved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/15',
  rejected: 'bg-slate-100 text-slate-500',
}

const EVIDENCE_BUCKET = 'reports'

function emit() {
  window.dispatchEvent(new Event(REPORTS_EVENT))
}

async function itemTitle(report: Report): Promise<string | null> {
  const table =
    report.item_type === 'apartment' ? 'apartments' : report.item_type === 'service' ? 'services' : 'local_deals'
  const { data } = await getSupabase().from(table).select('title').eq('id', report.item_id).maybeSingle()
  return (data as { title?: string } | null)?.title ?? null
}

export async function fetchReportCase(id: string): Promise<ReportCase> {
  const { data, error } = await getSupabase().rpc('report_case_header', { p_id: id })
  if (error) throw error
  if (!data) throw new Error('Обращение не найдено или нет доступа')
  return data as ReportCase
}

export async function fetchReportMessages(reportId: string): Promise<ReportMessage[]> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('report_messages')
    .select('*')
    .eq('report_id', reportId)
    .order('created_at', { ascending: true })
  if (error) throw error
  const messages = (data ?? []) as ReportMessage[]
  const ids = [...new Set(messages.map((message) => message.author_id).filter(Boolean))] as string[]
  if (!ids.length) return messages
  const { data: profiles } = await sb.from('profiles').select('id, full_name, email').in('id', ids)
  const names = new Map<string, string>()
  for (const profile of (profiles ?? []) as { id: string; full_name: string | null; email: string | null }[]) {
    names.set(profile.id, profile.full_name || profile.email || 'Пользователь')
  }
  return messages.map((message) => ({
    ...message,
    author_name: message.author_id ? names.get(message.author_id) ?? null : null,
  }))
}

export async function uploadEvidence(file: File, userId: string): Promise<string> {
  const sb = getSupabase()
  const blob = await compressImage(file)
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
  const { error } = await sb.storage.from(EVIDENCE_BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  })
  if (error) throw error
  return path
}

export async function evidenceUrl(path: string): Promise<string | null> {
  const { data, error } = await getSupabase().storage.from(EVIDENCE_BUCKET).createSignedUrl(path, 3600)
  if (error) return null
  return data?.signedUrl ?? null
}

export async function sendReportMessage(input: {
  reportId: string
  body: string
  file?: File | null
  imagePath?: string | null
  imageUrl?: string | null
  isAdmin: boolean
  audience?: ReportAudience
}): Promise<void> {
  const sb = getSupabase()
  const { data: auth } = await sb.auth.getUser()
  const user = auth.user
  if (!user) throw new Error('Нужно войти в аккаунт')
  const body = input.body.trim()
  const imageUrl = input.imageUrl?.trim() || null
  if (!body && !input.file && !imageUrl) return
  const imagePath = input.imagePath ?? (input.file ? await uploadEvidence(input.file, user.id) : null)
  const { error } = await sb.from('report_messages').insert({
    report_id: input.reportId,
    author_id: user.id,
    by_admin: input.isAdmin,
    audience: input.audience ?? 'all',
    body: body.slice(0, 2000),
    image_path: imagePath,
    image_url: imageUrl,
  })
  if (error) throw error
  emit()
}

export async function setReportStatus(
  id: string,
  status: ReportStatus,
  adminNote?: string,
): Promise<void> {
  const sb = getSupabase()
  const { data, error } = await sb
    .from('reports')
    .update({ status, ...(adminNote !== undefined ? { admin_note: adminNote } : {}) })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data?.length) throw new Error('Нет прав на изменение обращения')
  emit()
}

export async function fetchMyReports(): Promise<Report[]> {
  const sb = getSupabase()
  const { data: auth } = await sb.auth.getUser()
  if (!auth.user) return []
  const { data, error } = await sb
    .from('reports')
    .select('*')
    .eq('reporter_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  const reports = (data ?? []) as Report[]
  return Promise.all(reports.map(async (report) => ({ ...report, item_title: await itemTitle(report) })))
}

export async function countUnreadNotifications(): Promise<number> {
  const sb = getSupabase()
  const { data: auth } = await sb.auth.getUser()
  if (!auth.user) return 0
  const { data, error } = await sb
    .from('notifications')
    .select('amount')
    .eq('user_id', auth.user.id)
    .is('read_at', null)
  if (error) return 0
  return (data ?? []).reduce((sum, row) => sum + ((row as { amount?: number }).amount ?? 1), 0)
}

export async function fetchNotifications(limit = 12): Promise<AppNotification[]> {
  const sb = getSupabase()
  const { data: auth } = await sb.auth.getUser()
  if (!auth.user) return []
  const { data, error } = await sb
    .from('notifications')
    .select('*')
    .eq('user_id', auth.user.id)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as AppNotification[]
}

export async function markNotificationRead(id: string): Promise<void> {
  await getSupabase().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
  emit()
}

export async function markAllNotificationsRead(): Promise<void> {
  const sb = getSupabase()
  const { data: auth } = await sb.auth.getUser()
  if (!auth.user) return
  await sb
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', auth.user.id)
    .is('read_at', null)
  emit()
}

export async function fetchReportTemplates(): Promise<ReportTemplate[]> {
  const { data, error } = await getSupabase()
    .from('report_templates')
    .select('id, title, body, sort')
    .order('sort', { ascending: true })
  if (error) return []
  return (data ?? []) as ReportTemplate[]
}

export async function saveReportTemplate(input: { id?: string; title: string; body: string }): Promise<void> {
  const sb = getSupabase()
  const payload = { title: input.title.trim().slice(0, 80), body: input.body.trim().slice(0, 600) }
  const { error } = input.id
    ? await sb.from('report_templates').update(payload).eq('id', input.id)
    : await sb.from('report_templates').insert({ ...payload, sort: Date.now() % 100000 })
  if (error) throw error
}

export async function deleteReportTemplate(id: string): Promise<void> {
  const { error } = await getSupabase().from('report_templates').delete().eq('id', id)
  if (error) throw error
}

export async function fetchReportStats(reportId: string): Promise<ReportSubjectStats | null> {
  const { data, error } = await getSupabase().rpc('report_subject_stats', { p_report: reportId })
  if (error) return null
  return (data as ReportSubjectStats | null) ?? null
}

export async function unblockUser(userId: string): Promise<void> {
  const { error } = await getSupabase().rpc('unblock_user', { p_user: userId })
  if (error) throw error
}
