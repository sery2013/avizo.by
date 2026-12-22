// Отправка push-уведомлений: новые объявления по сохранённым поискам,
// снижение цены в избранном, новые сообщения. Запускается pg_cron каждые 10 минут.
import webpush from 'npm:web-push@3.6.7'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
const CRON_SECRET = Deno.env.get('PUSH_CRON_SECRET') ?? ''
const SITE = 'https://avizo.by'

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails('mailto:support@avizo.by', VAPID_PUBLIC, VAPID_PRIVATE)
}

const HEADERS = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
}

// Браузер присылает предварительный OPTIONS-запрос: без этих заголовков
// supabase-js получает «Failed to send a request to the Edge Function».
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-push-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}

async function rest<T>(path: string): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: HEADERS })
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`)
  return (await response.json()) as T
}

async function restDelete(path: string): Promise<void> {
  await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: 'DELETE', headers: HEADERS })
}

async function restInsert(table: string, rows: unknown[]): Promise<void> {
  if (!rows.length) return
  await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...HEADERS, Prefer: 'return=minimal,resolution=merge-duplicates' },
    body: JSON.stringify(rows),
  })
}

function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

function money(value: number | null, unit?: string | null): string {
  if (!value) return ''
  const rounded = Math.round(value)
  if (unit === 'day') return `${rounded} BYN/сутки`
  if (unit === 'hour') return `${rounded} BYN/час`
  return `${rounded} BYN`
}

interface Subscription {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}

interface Profile {
  id: string
  push_searches: boolean
  push_messages: boolean
  push_price: boolean
}

interface SavedSearch {
  id: string
  user_id: string
  title: string
  kind: 'apartment' | 'service' | 'deal'
  city: string | null
  rooms: number | null
  price_min: number | null
  price_max: number | null
  category: string | null
  query: string | null
  last_seen_at: string
}

interface Listing {
  id: string
  title: string
  city?: string
  price?: number
  price_from?: number
  price_unit?: string
  created_at: string
}

const TABLE: Record<SavedSearch['kind'], string> = {
  apartment: 'apartments',
  service: 'services',
  deal: 'local_deals',
}

async function findMatches(search: SavedSearch): Promise<Listing[]> {
  const table = TABLE[search.kind]
  const params = [
    `select=id,title,city,created_at${search.kind === 'service' ? ',price_from,price_unit' : ',price,price_unit'}`,
    'is_active=eq.true',
    `created_at=gt.${search.last_seen_at}`,
    'order=created_at.desc',
    'limit=3',
  ]
  if (search.city) params.push(`city=eq.${encodeURIComponent(search.city)}`)
  if (search.kind === 'apartment' && search.rooms !== null) params.push(`rooms=eq.${search.rooms}`)
  if (search.category) params.push(`category=eq.${encodeURIComponent(search.category)}`)
  if (search.query) params.push(`title=ilike.*${encodeURIComponent(search.query)}*`)
  const priceColumn = search.kind === 'service' ? 'price_from' : 'price'
  if (search.price_min) params.push(`${priceColumn}=gte.${search.price_min}`)
  if (search.price_max) params.push(`${priceColumn}=lte.${search.price_max}`)
  try {
    return await rest<Listing[]>(`${table}?${params.join('&')}`)
  } catch {
    return []
  }
}

interface Payload {
  title: string
  body: string
  url: string
  tag: string
}

async function send(subscriptions: Subscription[], payload: Payload): Promise<{ sent: number; gone: string[] }> {
  let sent = 0
  const gone: string[] = []
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
          { TTL: 3600, urgency: 'normal' },
        )
        sent += 1
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) gone.push(sub.endpoint)
      }
    }),
  )
  return { sent, gone }
}

async function run() {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) {
    return json({ error: 'нет ключей VAPID' }, 500)
  }

  const profiles = await rest<Profile[]>(
    'profiles?select=id,push_searches,push_messages,push_price&push_enabled=eq.true&limit=2000',
  )
  if (!profiles.length) return json({ sent: 0, reason: 'нет подписчиков' })

  const profileMap = new Map(profiles.map((row) => [row.id, row]))
  const subscriptions = await rest<Subscription[]>('push_subscriptions?select=id,user_id,endpoint,p256dh,auth&limit=5000')
  const subsByUser = new Map<string, Subscription[]>()
  for (const sub of subscriptions) {
    if (!profileMap.has(sub.user_id)) continue
    const list = subsByUser.get(sub.user_id) ?? []
    list.push(sub)
    subsByUser.set(sub.user_id, list)
  }
  if (!subsByUser.size) return json({ sent: 0, reason: 'нет подписок' })

  const stats = { search: 0, price: 0, message: 0, cleaned: 0 }
  const gone: string[] = []
  const now = Date.now()

  // 1. Новые объявления по сохранённым поискам.
  const searches = await rest<SavedSearch[]>(
    'saved_searches?select=*&notify_site=eq.true&order=created_at.desc&limit=500',
  )
  const recentLog = await rest<{ user_id: string; ref: string }[]>(
    `push_log?select=user_id,ref&kind=eq.search&sent_at=gte.${new Date(now - 20 * 3600e3).toISOString()}&limit=5000`,
  )
  const recentSearchLog = new Set(recentLog.map((row) => `${row.user_id}:${row.ref}`))

  for (const search of searches) {
    const profile = profileMap.get(search.user_id)
    if (!profile?.push_searches) continue
    if (recentSearchLog.has(`${search.user_id}:${search.id}`)) continue
    const matches = await findMatches(search)
    if (!matches.length) continue
    const subs = subsByUser.get(search.user_id)
    if (!subs?.length) continue

    const first = matches[0]
    const price = money(first.price ?? first.price_from ?? null, first.price_unit)
    const title =
      matches.length === 1
        ? `Новое по поиску «${search.title || search.city || 'объявления'}»`
        : `${matches.length} ${plural(matches.length, 'новое объявление', 'новых объявления', 'новых объявлений')} по поиску`
    const body = price ? `${first.title} - ${price}` : first.title

    const result = await send(subs, {
      title,
      body,
      url: `${SITE}/profile/searches`,
      tag: `search-${search.id}`,
    })
    stats.search += result.sent
    gone.push(...result.gone)
    if (result.sent > 0) {
      await restInsert('push_log', [{ user_id: search.user_id, kind: 'search', ref: search.id }])
      await fetch(`${SUPABASE_URL}/rest/v1/saved_searches?id=eq.${search.id}`, {
        method: 'PATCH',
        headers: HEADERS,
        body: JSON.stringify({ last_seen_at: new Date().toISOString() }),
      })
    }
  }

  // 2. Снижение цены в избранном.
  const sincePrice = new Date(now - 24 * 3600e3).toISOString()
  const history = await rest<{ kind: string; item_id: string; price: number; recorded_at: string }[]>(
    `price_history?select=kind,item_id,price,recorded_at&recorded_at=gte.${sincePrice}&order=recorded_at.desc&limit=3000`,
  )
  const groups = new Map<string, { kind: string; item_id: string; prices: number[] }>()
  for (const row of history) {
    const key = `${row.kind}:${row.item_id}`
    const group = groups.get(key) ?? { kind: row.kind, item_id: row.item_id, prices: [] }
    if (group.prices.length < 2) group.prices.push(Number(row.price))
    groups.set(key, group)
  }
  const drops = [...groups.values()].filter((group) => group.prices.length === 2 && group.prices[0] < group.prices[1])
  const recentPriceLog = await rest<{ user_id: string; ref: string }[]>(
    `push_log?select=user_id,ref&kind=eq.price&sent_at=gte.${sincePrice}&limit=5000`,
  )
  const recentPriceSet = new Set(recentPriceLog.map((row) => `${row.user_id}:${row.ref}`))

  for (const drop of drops) {
    const itemType = drop.kind === 'apartment' ? 'apartment' : 'service'
    const bookmarks = await rest<{ user_id: string }[]>(
      `bookmarks?select=user_id&item_type=eq.${itemType}&item_id=eq.${drop.item_id}&limit=500`,
    )
    if (!bookmarks.length) continue
    const table = drop.kind === 'apartment' ? 'apartments' : 'services'
    const priceField = drop.kind === 'apartment' ? 'price' : 'price_from'
    const listings = await rest<Record<string, unknown>[]>(
      `${table}?select=id,title,${priceField}&id=eq.${drop.item_id}&limit=1`,
    )
    const listing = listings[0]
    if (!listing) continue
    const title = String(listing.title ?? 'Объявление')
    const diff = Math.round(drop.prices[1] - drop.prices[0])
    for (const bookmark of bookmarks) {
      const profile = profileMap.get(bookmark.user_id)
      if (!profile?.push_price) continue
      if (recentPriceSet.has(`${bookmark.user_id}:${drop.item_id}`)) continue
      const subs = subsByUser.get(bookmark.user_id)
      if (!subs?.length) continue
      const result = await send(subs, {
        title: `Цена упала на ${diff} BYN`,
        body: `${title}: было ${Math.round(drop.prices[1])}, стало ${Math.round(drop.prices[0])}`,
        url: `${SITE}/listing/${itemType}/${drop.item_id}`,
        tag: `price-${drop.item_id}`,
      })
      stats.price += result.sent
      gone.push(...result.gone)
      if (result.sent > 0) {
        await restInsert('push_log', [{ user_id: bookmark.user_id, kind: 'price', ref: drop.item_id }])
      }
    }
  }

  // 3. Новые сообщения.
  const sinceMessages = new Date(now - 20 * 60e3).toISOString()
  const messages = await rest<
    {
      id: string
      to_user: string
      from_user: string
      from_name: string | null
      listing_kind: string
      listing_id: string
      listing_title: string | null
    }[]
  >(
    `messages?select=id,to_user,from_user,from_name,listing_kind,listing_id,listing_title&read_at=is.null&is_auto=eq.false&created_at=gte.${sinceMessages}&order=created_at.desc&limit=300`,
  )
  const recentMessageLog = await rest<{ user_id: string; ref: string }[]>(
    `push_log?select=user_id,ref&kind=eq.message&sent_at=gte.${new Date(now - 2 * 3600e3).toISOString()}&limit=5000`,
  )
  const recentMessageSet = new Set(recentMessageLog.map((row) => `${row.user_id}:${row.ref}`))

  const seenThreads = new Set<string>()
  for (const message of messages) {
    const thread = `${message.listing_kind}:${message.listing_id}:${message.from_user}`
    const key = `${message.to_user}:${thread}`
    if (seenThreads.has(key)) continue
    seenThreads.add(key)
    const profile = profileMap.get(message.to_user)
    if (!profile?.push_messages) continue
    if (recentMessageSet.has(key)) continue
    const subs = subsByUser.get(message.to_user)
    if (!subs?.length) continue
    const result = await send(subs, {
      title: `${message.from_name || 'Покупатель'} написал вам`,
      body: message.listing_title ? `По объявлению «${message.listing_title}»` : 'Откройте переписку, чтобы ответить',
      url: `${SITE}/profile/messages/${message.listing_kind}/${message.listing_id}/${message.from_user}`,
      tag: `message-${thread}`,
    })
    stats.message += result.sent
    gone.push(...result.gone)
    if (result.sent > 0) {
      await restInsert('push_log', [{ user_id: message.to_user, kind: 'message', ref: thread }])
    }
  }

  for (const endpoint of new Set(gone)) {
    await restDelete(`push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`)
    stats.cleaned += 1
  }

  return json({ ok: true, ...stats })
}

// Проверочное уведомление самому себе: вызывается из кабинета с токеном пользователя.
async function sendTest(request: Request) {
  const auth = request.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ error: 'нужен вход' }, 401)
  const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SERVICE_KEY, Authorization: auth },
  })
  if (!userResponse.ok) return json({ error: 'нужен вход' }, 401)
  const user = (await userResponse.json()) as { id?: string }
  if (!user.id) return json({ error: 'нужен вход' }, 401)

  const subs = await rest<Subscription[]>(
    `push_subscriptions?select=id,user_id,endpoint,p256dh,auth&user_id=eq.${user.id}&limit=10`,
  )
  if (!subs.length) return json({ error: 'нет подписки' }, 400)

  const result = await send(subs, {
    title: 'Уведомления работают',
    body: 'Так будут приходить новые объявления по вашим поискам',
    url: `${SITE}/profile`,
    tag: 'test',
  })
  for (const endpoint of new Set(result.gone)) {
    await restDelete(`push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`)
  }
  return json({ ok: true, sent: result.sent })
}

interface MessageRow {
  id: string
  to_user: string
  from_user: string
  from_name: string | null
  listing_kind: string
  listing_id: string
  listing_title: string | null
  is_auto: boolean | null
}

// Мгновенное уведомление о только что отправленном сообщении.
// Вызывает отправитель из браузера, поэтому его личность проверяем по токену.
async function sendMessageNow(request: Request, messageId: string) {
  const auth = request.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ error: 'нужен вход' }, 401)
  const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SERVICE_KEY, Authorization: auth },
  })
  if (!userResponse.ok) return json({ error: 'нужен вход' }, 401)
  const user = (await userResponse.json()) as { id?: string }
  if (!user.id) return json({ error: 'нужен вход' }, 401)

  const rows = await rest<MessageRow[]>(
    `messages?select=id,to_user,from_user,from_name,listing_kind,listing_id,listing_title,is_auto&id=eq.${messageId}&limit=1`,
  )
  const message = rows[0]
  if (!message) return json({ error: 'нет сообщения' }, 404)
  if (message.from_user !== user.id) return json({ error: 'forbidden' }, 403)
  if (message.is_auto) return json({ ok: true, skipped: 'auto' })

  const profile = (
    await rest<Profile[]>(`profiles?select=id,push_messages&id=eq.${message.to_user}&limit=1`)
  )[0]
  if (!profile?.push_messages) return json({ ok: true, skipped: 'off' })

  const thread = `${message.listing_kind}:${message.listing_id}:${message.from_user}`
  const logged = await rest<{ id: number }[]>(
    `push_log?select=id&kind=eq.message&user_id=eq.${message.to_user}&ref=eq.${encodeURIComponent(thread)}&limit=1`,
  )
  if (logged.length) return json({ ok: true, skipped: 'dupe' })

  const subs = await rest<Subscription[]>(
    `push_subscriptions?select=id,user_id,endpoint,p256dh,auth&user_id=eq.${message.to_user}&limit=10`,
  )
  if (!subs.length) return json({ ok: true, skipped: 'no-subs' })

  const result = await send(subs, {
    title: `${message.from_name || 'Покупатель'} написал вам`,
    body: message.listing_title ? `По объявлению «${message.listing_title}»` : 'Откройте переписку, чтобы ответить',
    url: `${SITE}/profile/messages/${message.listing_kind}/${message.listing_id}/${message.from_user}`,
    tag: `message-${thread}`,
  })
  if (result.sent > 0) {
    await restInsert('push_log', [{ user_id: message.to_user, kind: 'message', ref: thread }])
  }
  for (const endpoint of new Set(result.gone)) {
    await restDelete(`push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`)
  }
  return json({ ok: true, sent: result.sent })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS })

  try {
    const body = await request.clone().json().catch(() => ({})) as { test?: boolean; messageId?: string }
    if (body.messageId) return await sendMessageNow(request, body.messageId)
    if (body.test) return await sendTest(request)
    if (CRON_SECRET && request.headers.get('x-push-secret') !== CRON_SECRET) {
      return json({ error: 'forbidden' }, 403)
    }
    return await run()
  } catch (error) {
    return json({ error: String(error) }, 500)
  }
})
