import { useSyncExternalStore } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'avizo-theme'
const THEME_COLOR: Record<ResolvedTheme, string> = { light: '#f8fafc', dark: '#121f18' }

/** Цвет полосы телефона берём из темы (--app-bar-color), чтобы он всегда совпадал с фоном. */
function barColor(resolved: ResolvedTheme) {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--app-bar-color').trim()
  return value || THEME_COLOR[resolved]
}

const listeners = new Set<() => void>()

function media() {
  return typeof window === 'undefined' ? null : window.matchMedia('(prefers-color-scheme: dark)')
}

export function getMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system'
  const stored = window.localStorage.getItem(STORAGE_KEY)
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode === 'light' || mode === 'dark') return mode
  return media()?.matches ? 'dark' : 'light'
}

export function applyTheme(mode: ThemeMode = getMode()) {
  if (typeof document === 'undefined') return
  const resolved = resolveTheme(mode)
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  document.documentElement.style.colorScheme = resolved
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barColor(resolved))
}

export function setTheme(mode: ThemeMode) {
  window.localStorage.setItem(STORAGE_KEY, mode)
  applyTheme(mode)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const query = media()
  const onChange = () => {
    if (getMode() === 'system') {
      applyTheme('system')
      listener()
    }
  }
  query?.addEventListener('change', onChange)
  return () => {
    listeners.delete(listener)
    query?.removeEventListener('change', onChange)
  }
}

/** Тема приложения: светлая, тёмная или как в телефоне. */
export function useTheme() {
  const mode = useSyncExternalStore(subscribe, getMode, () => 'system' as ThemeMode)
  return { mode, resolved: resolveTheme(mode), setMode: setTheme }
}
