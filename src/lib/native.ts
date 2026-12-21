import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import { listenNativeAuth } from './nativeAuth'

const APP_HOSTS = new Set(['avizo.by', 'www.avizo.by'])

/** Схемы, которые открывает телефон: звонок, почта, мессенджеры, карты. */
const SYSTEM_SCHEMES = new Set([
  'tel:',
  'mailto:',
  'sms:',
  'whatsapp:',
  'viber:',
  'tg:',
  'telegram:',
  'intent:',
  'geo:',
  'market:',
])

export const isNative = () => Capacitor.isNativePlatform()

function openOutside(url: string) {
  if (isNative()) {
    // Переход по ссылке перехватывает Capacitor и отдаёт системному приложению.
    window.location.href = url
    return
  }
  if (/^https?:/i.test(url)) window.open(url, '_blank', 'noopener,noreferrer')
  else window.location.href = url
}

function handleClick(event: MouseEvent) {
  const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
  if (!link) return

  const raw = link.getAttribute('href') ?? ''
  if (!raw || raw.startsWith('#') || raw.startsWith('javascript:')) return

  let url: URL
  try {
    url = new URL(raw, window.location.href)
  } catch {
    return
  }

  const systemScheme = SYSTEM_SCHEMES.has(url.protocol)
  const sameSite = url.hostname === window.location.hostname || APP_HOSTS.has(url.hostname)
  const foreignSite = !sameSite && (url.protocol === 'https:' || url.protocol === 'http:')
  if (!systemScheme && !foreignSite) return

  event.preventDefault()
  openOutside(url.href)
}

/**
 * В приложении ссылки на чужие сайты, звонки и мессенджеры уходят в системные
 * приложения, иначе WebView показывает белый экран с ошибкой.
 */
export function setupNativeShell() {
  document.addEventListener('click', handleClick, true)
  if (!isNative()) return

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    if (window.location.pathname !== '/' && (canGoBack || window.history.length > 1)) {
      window.history.back()
      return
    }
    void CapApp.exitApp()
  })

  // Полоса телефона повторяет цвет шапки сайта: в тёмной теме она тёмная, а не синяя.
  const syncStatusBar = () => {
    const color = getComputedStyle(document.documentElement).getPropertyValue('--app-bar-color').trim()
    const dark = document.documentElement.classList.contains('dark')
    void StatusBar.setBackgroundColor({ color: color || (dark ? '#121f18' : '#dbe9ff') }).catch(() => {})
    void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {})
  }
  syncStatusBar()
  new MutationObserver(syncStatusBar).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })
  void SplashScreen.hide().catch(() => {})
  listenNativeAuth()
}
