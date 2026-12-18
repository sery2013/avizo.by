import { Capacitor } from '@capacitor/core'
import { Browser } from '@capacitor/browser'
import { App as CapApp } from '@capacitor/app'
import { getSupabase } from './supabase'

/** Схема возврата из браузера в приложение: прописана в AndroidManifest. */
export const NATIVE_AUTH_CALLBACK = 'by.avizo.app://auth-callback'

/** Флаг «вход начат в браузере из приложения»: переживает редиректы OAuth. */
const PENDING_KEY = 'avizo:native-auth'
const PENDING_TTL = 30 * 60 * 1000

export type NativeAuthProvider = 'google' | 'yandex' | 'telegram'

export const isNativeApp = () => Capacitor.isNativePlatform()

export function markNativeAuthPending(provider: NativeAuthProvider) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ provider, at: Date.now() }))
  } catch {
    // приватный режим: без флага вход всё равно завершится, если сайт сохранит параметры
  }
}

export function readNativeAuthPending(): NativeAuthProvider | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { provider?: NativeAuthProvider; at?: number }
    if (!parsed.provider || !parsed.at || Date.now() - parsed.at > PENDING_TTL) {
      localStorage.removeItem(PENDING_KEY)
      return null
    }
    return parsed.provider
  } catch {
    return null
  }
}

export function clearNativeAuthPending() {
  try {
    localStorage.removeItem(PENDING_KEY)
  } catch {
    // ничего страшного
  }
}

/** Адрес страницы-моста на сайте: её открывает приложение в системном браузере. */
export function authBridgeUrl(provider: NativeAuthProvider): string {
  return `${window.location.origin}/?native_auth=${provider}`
}

export function authCallbackUrl(accessToken: string, refreshToken: string, provider: string): string {
  const params = new URLSearchParams({ access_token: accessToken, refresh_token: refreshToken, provider })
  return `${NATIVE_AUTH_CALLBACK}?${params.toString()}`
}

/** Кнопки входа в приложении открывают вход в системном браузере. */
export async function startNativeAuth(provider: NativeAuthProvider): Promise<void> {
  markNativeAuthPending(provider)
  await Browser.open({ url: authBridgeUrl(provider) })
}

/**
 * Возврат из браузера: закрываем вкладку и поднимаем сессию в WebView.
 * Токены приходят в адресе by.avizo.app://auth-callback?access_token=...
 */
export async function completeNativeAuth(url: string): Promise<boolean> {
  if (!url.startsWith(NATIVE_AUTH_CALLBACK)) return false
  await Browser.close().catch(() => undefined)

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return true
  }
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''))
  const access = parsed.searchParams.get('access_token') ?? hash.get('access_token')
  const refresh = parsed.searchParams.get('refresh_token') ?? hash.get('refresh_token')

  if (access && refresh) {
    const { error } = await getSupabase().auth.setSession({ access_token: access, refresh_token: refresh })
    if (error) throw error
    clearNativeAuthPending()
    return true
  }

  // Яндекс возвращает одноразовый token_hash, а не токены сессии.
  const tokenHash = parsed.searchParams.get('yandex_token') ?? parsed.searchParams.get('token_hash')
  if (tokenHash) {
    const { error } = await getSupabase().auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' })
    if (error) throw error
    clearNativeAuthPending()
  }
  return true
}

/** Слушаем возврат из браузера: и при запуске приложения по ссылке, и при сворачивании. */
export function listenNativeAuth() {
  if (!Capacitor.isNativePlatform()) return

  void CapApp.addListener('appUrlOpen', ({ url }) => {
    void completeNativeAuth(url).catch((error) => console.warn('native auth failed:', error))
  })

  void CapApp.getLaunchUrl()
    .then((result) => (result?.url ? completeNativeAuth(result.url) : false))
    .catch(() => undefined)
}
