import { getSupabase } from './supabase'

export interface PushSettings {
  enabled: boolean
  searches: boolean
  messages: boolean
  price: boolean
  expiry: boolean
  /** Подписка именно этого браузера: общий флаг включён и на других устройствах тоже. */
  deviceOn: boolean
}

export type PushState = 'unsupported' | 'denied' | 'default' | 'granted'

const SETTINGS_SELECT = 'push_enabled, push_searches, push_messages, push_price, push_expiry'

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Приложение на Android - это WebView, а в нём Push API не работает: нужны нативные уведомления. */
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false
  const capacitor = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return Boolean(capacitor?.isNativePlatform?.())
}

/** iOS отдаёт push только установленному приложению (иконка на экране «Домой»). */
export function isIosWithoutInstall(): boolean {
  if (typeof navigator === 'undefined') return false
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return ios && !standalone
}

export function pushState(): PushState {
  if (!pushSupported()) return 'unsupported'
  const permission = Notification.permission
  if (permission === 'granted') return 'granted'
  if (permission === 'denied') return 'denied'
  return 'default'
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(normalized)
  const output = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}

async function vapidKey(): Promise<string> {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('site_settings').select('vapid_public_key').eq('id', 'main').maybeSingle()
  if (error) throw new Error(error.message)
  const key = (data as { vapid_public_key?: string | null } | null)?.vapid_public_key
  if (!key) throw new Error('Уведомления пока не настроены')
  return key
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration()
  const reg = existing ?? (await navigator.serviceWorker.ready)
  // Без обработчика push в активном воркере уведомление не покажется, поэтому ждём новую версию.
  if (reg.waiting) {
    reg.waiting.postMessage({ type: 'SKIP_WAITING' })
    await new Promise((resolve) => {
      const done = () => resolve(null)
      navigator.serviceWorker.addEventListener('controllerchange', done, { once: true })
      window.setTimeout(done, 3000)
    })
    return (await navigator.serviceWorker.getRegistration()) ?? reg
  }
  return reg
}

export async function hasDeviceSubscription(): Promise<boolean> {
  if (!pushSupported()) return false
  try {
    const reg = await navigator.serviceWorker.getRegistration()
    const subscription = await reg?.pushManager.getSubscription()
    return Boolean(subscription)
  } catch {
    return false
  }
}

export async function readPushSettings(userId: string): Promise<PushSettings> {
  const supabase = getSupabase()
  const [{ data, error }, deviceOn] = await Promise.all([
    supabase.from('profiles').select(SETTINGS_SELECT).eq('id', userId).maybeSingle(),
    hasDeviceSubscription(),
  ])
  if (error) throw new Error(error.message)
  const row = (data ?? {}) as Record<string, boolean | null>
  return {
    enabled: Boolean(row.push_enabled),
    searches: row.push_searches !== false,
    messages: row.push_messages !== false,
    price: row.push_price !== false,
    expiry: row.push_expiry !== false,
    deviceOn,
  }
}

export async function savePushSettings(userId: string, patch: Partial<PushSettings>): Promise<void> {
  const supabase = getSupabase()
  const payload: Record<string, boolean> = {}
  if (patch.enabled !== undefined) payload.push_enabled = patch.enabled
  if (patch.searches !== undefined) payload.push_searches = patch.searches
  if (patch.messages !== undefined) payload.push_messages = patch.messages
  if (patch.price !== undefined) payload.push_price = patch.price
  if (patch.expiry !== undefined) payload.push_expiry = patch.expiry
  if (!Object.keys(payload).length) return
  const { error } = await supabase.from('profiles').update(payload).eq('id', userId)
  if (error) throw new Error(error.message)
}

async function saveSubscription(userId: string, subscription: PushSubscription): Promise<void> {
  const supabase = getSupabase()
  const json = subscription.toJSON()
  const keys = json.keys ?? {}
  if (!json.endpoint || !keys.p256dh || !keys.auth) throw new Error('Браузер не выдал ключи подписки')
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: json.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      user_agent: navigator.userAgent.slice(0, 300),
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,endpoint' },
  )
  if (error) throw new Error(error.message)
}

function friendlyError(error: unknown): Error {
  const text =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : ((error as { message?: string } | null)?.message ?? String(error))
  if (/permission|denied/i.test(text)) return new Error('Браузер не дал разрешение на уведомления')
  if (/push service|registration failed|network/i.test(text)) {
    return new Error('Сервис уведомлений недоступен, попробуйте позже')
  }
  return new Error(text)
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => window.setTimeout(() => reject(new Error('Браузер не ответил, попробуйте ещё раз')), ms)),
  ])
}

export async function enablePush(userId: string): Promise<void> {
  if (!pushSupported()) throw new Error('Этот браузер не поддерживает уведомления')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Уведомления запрещены в настройках браузера')

  const key = await vapidKey()
  const reg = await registration()
  const existing = await reg.pushManager.getSubscription()
  const subscription =
    existing ??
    (await withTimeout(
      reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      }),
      20000,
    ).catch((error) => {
      throw friendlyError(error)
    }))

  await saveSubscription(userId, subscription)
  await savePushSettings(userId, { enabled: true })
}

export async function disablePush(userId: string): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration()
  const subscription = await reg?.pushManager.getSubscription()
  const supabase = getSupabase()
  if (subscription) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
    await subscription.unsubscribe()
  }
  // Общий флаг снимаем, только если не осталось других устройств.
  const { count } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
  if (!count) await savePushSettings(userId, { enabled: false })
}

/** Показывает уведомление без сервера: проверка, что браузер и система их не глушат. */
export async function showLocalNotification(): Promise<void> {
  const reg = await withTimeout(registration(), 10000)
  await reg.showNotification('Avizo BY', {
    body: 'Проверка показа на этом устройстве',
    icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
    badge: `${import.meta.env.BASE_URL}icons/icon-192.png`,
    tag: 'local-test',
    data: { url: import.meta.env.BASE_URL },
  })
}

export async function sendTestPush(): Promise<void> {
  if (!(await hasDeviceSubscription())) {
    throw new Error('На этом устройстве уведомления не включены. Включите переключатель выше.')
  }
  const supabase = getSupabase()
  const { error } = await supabase.functions.invoke('push-send', { body: { test: true } })
  if (!error) return

  let text = error.message
  const context = (error as { context?: { json?: () => Promise<unknown> } }).context
  if (context?.json) {
    try {
      const body = (await context.json()) as { error?: string }
      if (body?.error) text = body.error
    } catch {
      // тело ответа не JSON, оставляем текст ошибки как есть
    }
  }
  if (/нет подписчиков|нет подписк/i.test(text)) {
    throw new Error('Сначала включите уведомления на этом устройстве')
  }
  throw new Error(text)
}
