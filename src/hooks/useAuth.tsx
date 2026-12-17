import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { ADMIN_EMAIL, appRedirectUrl, getSupabase, isSupabaseConfigured, yandexAuthStartUrl } from '../lib/supabase'
import type { Profile } from '../lib/types'
import { errorMessage } from '../lib/queries'

export const YANDEX_PROVIDER = (import.meta.env.VITE_YANDEX_PROVIDER || 'yandex').trim()

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  isAdmin: boolean
  displayName: string
  signInWithGoogle: () => Promise<void>
  signInWithYandex: () => Promise<void>
  signInWithPassword: (email: string, password: string, captchaToken?: string | null) => Promise<void>
  signUpWithPassword: (email: string, password: string, captchaToken?: string | null) => Promise<string | null>
  sendMagicLink: (email: string, captchaToken?: string | null) => Promise<void>
  resendConfirmation: (email: string, captchaToken?: string | null) => Promise<void>
  verifyEmailCode: (email: string, token: string) => Promise<void>
  sendPasswordReset: (email: string, captchaToken?: string | null) => Promise<void>
  updatePassword: (password: string) => Promise<void>
  passwordRecovery: boolean
  recoveryLinkBroken: boolean
  clearPasswordRecovery: () => void
  emailConfirmed: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  updateProfile: (patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'avatar_url'>>) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Ссылка из письма о сбросе пароля: Supabase добавляет type=recovery во фрагмент адреса. */
function recoveryLinkInUrl(): boolean {
  const { hash, search } = window.location
  return /(?:^|[#&?])type=recovery/.test(hash) || /(?:^|[#&?])type=recovery/.test(search)
}

/** Ссылка устарела или уже использована: Supabase пишет error_code во фрагмент. */
function recoveryLinkBroken(): boolean {
  return /error_code=otp_expired|error=access_denied/.test(window.location.hash)
}

function cleanAuthParams() {
  const url = new URL(window.location.href)
  const hasAuthParams =
    url.searchParams.has('code') ||
    url.searchParams.has('error') ||
    url.hash.includes('access_token') ||
    url.hash.includes('refresh_token')
  if (hasAuthParams) {
    window.history.replaceState({}, document.title, appRedirectUrl())
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [passwordRecovery, setPasswordRecovery] = useState(() =>
    typeof window === 'undefined' ? false : recoveryLinkInUrl(),
  )
  const [recoveryBroken, setRecoveryBroken] = useState(() =>
    typeof window === 'undefined' ? false : recoveryLinkBroken(),
  )
  const mounted = useRef(true)

  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null)
      return
    }
    const sb = getSupabase()
    const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle()
    if (!mounted.current) return
    if (error) {
      console.warn('profile load failed:', error.message)
    }
    if (data) {
      setProfile(data as Profile)
      return
    }

    const meta = user.user_metadata ?? {}
    const fallback = {
      id: user.id,
      email: user.email ?? null,
      full_name: (meta.full_name || meta.name || user.email || '').toString() || null,
      avatar_url: (meta.avatar_url || meta.picture || null) as string | null,
      phone: (meta.phone as string) || null,
      is_admin: false,
      created_at: new Date().toISOString(),
    }
    const { data: inserted } = await sb.from('profiles').insert(fallback).select('*').maybeSingle()
    if (!mounted.current) return
    setProfile((inserted as Profile) ?? (fallback as Profile))
  }, [])

  useEffect(() => {
    const url = new URL(window.location.href)
    const token = url.searchParams.get('yandex_token')
    if (!token) return
    url.searchParams.delete('yandex_token')
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`)
    void getSupabase()
      .auth.verifyOtp({ token_hash: token, type: 'magiclink' })
      .catch((error) => console.warn('yandex login failed:', error))
  }, [])

  useEffect(() => {
    mounted.current = true
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }
    const sb = getSupabase()

    sb.auth.getSession().then(({ data }) => {
      if (!mounted.current) return
      setSession(data.session)
      void loadProfile(data.session?.user ?? null).finally(() => {
        if (mounted.current) setLoading(false)
      })
    })

    const { data: subscription } = sb.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted.current) return
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        cleanAuthParams()
      }
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      setSession(nextSession)
      setLoading(false)
      setTimeout(() => {
        if (mounted.current) void loadProfile(nextSession?.user ?? null)
      }, 0)
    })

    return () => {
      mounted.current = false
      subscription.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signInWithOAuth = useCallback(async (provider: string, scopes?: string) => {
    const sb = getSupabase()
    const { error } = await sb.auth.signInWithOAuth({
      // Провайдер задаётся строкой: 'google', 'yandex' или 'custom:yandex' (см. README).
      provider: provider as never,
      options: {
        redirectTo: appRedirectUrl(),
        scopes,
      },
    })
    if (error) throw error
  }, [])

  const signInWithGoogle = useCallback(() => signInWithOAuth('google', 'email profile'), [signInWithOAuth])
  const signInWithYandex = useCallback(async () => {
    window.location.href = yandexAuthStartUrl(appRedirectUrl())
  }, [])

  const signInWithPassword = useCallback(async (email: string, password: string, captchaToken?: string | null) => {
    const sb = getSupabase()
    const { error } = await sb.auth.signInWithPassword({
      email: email.trim(),
      password,
      options: captchaToken ? { captchaToken } : undefined,
    })
    if (error) throw error
  }, [])

  const signUpWithPassword = useCallback(async (email: string, password: string, captchaToken?: string | null) => {
    const sb = getSupabase()
    const { data, error } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: appRedirectUrl(), ...(captchaToken ? { captchaToken } : {}) },
    })
    if (error) throw error
    if (data.session) return null
    return 'Аккаунт создан. Проверьте почту и подтвердите email, чтобы войти.'
  }, [])

  const resendConfirmation = useCallback(async (email: string, captchaToken?: string | null) => {
    const sb = getSupabase()
    const { error } = await sb.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: appRedirectUrl(), ...(captchaToken ? { captchaToken } : {}) },
    })
    if (error) throw error
  }, [])

  const verifyEmailCode = useCallback(async (email: string, token: string) => {
    const sb = getSupabase()
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: 'signup' })
    if (error) throw error
  }, [])

  const sendMagicLink = useCallback(async (email: string, captchaToken?: string | null) => {
    const sb = getSupabase()
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: appRedirectUrl(), ...(captchaToken ? { captchaToken } : {}) },
    })
    if (error) throw error
  }, [])

  const sendPasswordReset = useCallback(async (email: string, captchaToken?: string | null) => {
    const sb = getSupabase()
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: appRedirectUrl(),
      ...(captchaToken ? { captchaToken } : {}),
    })
    if (error) throw error
  }, [])

  const updatePassword = useCallback(async (password: string) => {
    const sb = getSupabase()
    const { error } = await sb.auth.updateUser({ password })
    if (error) throw error
    setPasswordRecovery(false)
    setRecoveryBroken(false)
  }, [])

  const clearPasswordRecovery = useCallback(() => {
    setPasswordRecovery(false)
    setRecoveryBroken(false)
  }, [])

  const signOut = useCallback(async () => {
    const sb = getSupabase()
    const { error } = await sb.auth.signOut()
    if (error) throw error
    setProfile(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    await loadProfile(session?.user ?? null)
  }, [loadProfile, session])

  const updateProfile = useCallback(
    async (patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'avatar_url'>>) => {
      const user = session?.user
      if (!user) throw new Error('Требуется вход')
      const sb = getSupabase()
      const { data, error } = await sb.from('profiles').update(patch).eq('id', user.id).select('*').maybeSingle()
      if (error) throw error
      if (data) setProfile(data as Profile)
    },
    [session],
  )

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return
    const sb = getSupabase()
    const touch = () => {
      if (document.visibilityState === 'hidden') return
      void sb.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', userId)
    }
    touch()
    // Отметка «был в сети» нужна только для зелёной точки в переписке:
    // раз в 5 минут достаточно, а записей в базу втрое меньше.
    const timer = window.setInterval(touch, 300_000)
    document.addEventListener('visibilitychange', touch)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', touch)
    }
  }, [session])

  const isAdmin = useMemo(() => {
    const email = (profile?.email || session?.user?.email || '').toLowerCase()
    return Boolean(profile?.is_admin) || (Boolean(ADMIN_EMAIL) && email === ADMIN_EMAIL)
  }, [profile, session])

  const displayName = useMemo(() => {
    return profile?.full_name || session?.user?.email?.split('@')[0] || 'Гость'
  }, [profile, session])

  const value: AuthContextValue = {
    session,
    user: session?.user ?? null,
    profile,
    loading,
    isAdmin,
    displayName,
    signInWithGoogle,
    signInWithYandex,
    signInWithPassword,
    signUpWithPassword,
    sendMagicLink,
    resendConfirmation,
    verifyEmailCode,
    sendPasswordReset,
    updatePassword,
    passwordRecovery,
    recoveryLinkBroken: recoveryBroken,
    clearPasswordRecovery,
    emailConfirmed: Boolean(session?.user?.email_confirmed_at),
    signOut,
    refreshProfile,
    updateProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

export function authErrorMessage(error: unknown): string {
  const message = errorMessage(error)
  const map: Record<string, string> = {
    'Invalid login credentials': 'Неверный email или пароль',
    'Email not confirmed': 'Email не подтверждён. Проверьте почту.',
    'User already registered': 'Пользователь с таким email уже зарегистрирован',
    'Password should be at least 6 characters': 'Пароль должен быть не короче 6 символов',
    'Email rate limit exceeded': 'Слишком много писем за последний час. Попробуйте позже.',
    'email rate limit exceeded': 'Слишком много писем за последний час. Попробуйте позже.',
    'Email address is invalid': 'Проверьте адрес почты',
    'Signups not allowed for this instance': 'Регистрация временно недоступна',
  }
  return map[message] ?? message
}
