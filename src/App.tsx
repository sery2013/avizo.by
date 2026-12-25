import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { EmailLinkSheet } from './components/EmailLinkSheet'
import { useSiteSettings } from './hooks/useSiteSettings'
import { MaintenancePage } from './pages/MaintenancePage'
import { BookmarksProvider } from './hooks/useBookmarks'
import { CityProvider, useCity } from './hooks/useCity'
import { ToastProvider } from './hooks/useToast'
import { Header } from './components/Header'
import { BottomNav } from './components/BottomNav'
import { CitySheet } from './components/CitySheet'
import { SiteFooter } from './components/SiteFooter'
import { OfflineBanner } from './components/OfflineBanner'
import { NativeAuthBridge } from './components/NativeAuthBridge'
import { ScrollToTop } from './components/ScrollToTop'
import { FeedPage } from './pages/FeedPage'
import { HomePage } from './pages/Home'
import { ProfilePage, BookmarksPage, MyListingsPage } from './pages/Profile'
import { SavedSearchesPage } from './pages/SavedSearchesPage'
import { CitiesPage } from './pages/CitiesPage'
import { ListingPage } from './pages/ListingPage'
import { MessageThreadPage } from './pages/MessageThreadPage'
import { MessagesPage } from './pages/MessagesPage'
import { SetupNotice } from './pages/SetupNotice'
import { PrivacyPage, TermsPage } from './pages/PrivacyPage'
import { isSupabaseConfigured } from './lib/supabase'
import { readNativeAuthPending } from './lib/nativeAuth'
import { trackEvent } from './lib/analytics'
import { useMetrika } from './hooks/useMetrika'
import { useRouteScroll } from './hooks/useRouteScroll'
import { ALL_CITIES, cityFromSlug, citySlug } from './lib/constants'
import { parsePreset } from './lib/presets'
import { MessageNotifications } from './hooks/MessageNotifications'
import { SearchX } from 'lucide-react'

const ListingEditor = lazy(() =>
  import('./pages/ListingEditor').then((m) => ({ default: m.ListingEditor })),
)
const AdminPage = lazy(() => import('./pages/Admin').then((m) => ({ default: m.AdminPage })))
const SellerPage = lazy(() => import('./pages/SellerPage').then((m) => ({ default: m.SellerPage })))
const ReportCasePage = lazy(() => import('./pages/ReportCasePage').then((m) => ({ default: m.ReportCasePage })))
const MyReportsPage = lazy(() => import('./pages/MyReportsPage').then((m) => ({ default: m.MyReportsPage })))

function PageLoader() {
  return (
    <div className="min-h-[70vh] space-y-3 px-4 py-6">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-24 rounded-2xl" />
      ))}
    </div>
  )
}

const CITY_TABS: Record<string, 'home' | 'masters' | 'services' | 'deals'> = {
  apartments: 'home',
  masters: 'masters',
  services: 'services',
  deals: 'deals',
}

/** Городская страница: /city/grodno и /city/grodno/masters. */
function CityPage() {
  const { slug, tab, sub } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { city, setCity } = useCity()
  const target = cityFromSlug(slug)

  const synced = useRef(false)

  useEffect(() => {
    synced.current = false
    if (target && target !== city) setCity(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  useEffect(() => {
    if (!target) return
    if (city === target) {
      synced.current = true
      return
    }
    // пока город из адреса не применился, не уводим со страницы
    if (!synced.current) return
    if (city === ALL_CITIES) {
      navigate({ pathname: '/apartments/', search: location.search }, { replace: true })
      return
    }
    const next = citySlug(city)
    if (next) {
      navigate(
        { pathname: `/city/${next}${tab ? `/${tab}` : ''}${sub ? `/${sub}` : ''}/`, search: location.search },
        { replace: true },
      )
    }
  }, [city, target, tab, sub, navigate, location.search])

  if (!target) return <NotFound />
  const feedTab = CITY_TABS[tab ?? ''] ?? 'home'
  return <FeedPage tab={feedTab} citySlug={slug} preset={parsePreset(sub, feedTab)} />
}

function AppShell() {
  const location = useLocation()
  const [cityOpen, setCityOpen] = useState(false)
  const { settings, loading: settingsLoading } = useSiteSettings()
  const { isAdmin, loading: authLoading } = useAuth()
  const maintenance = Boolean(settings?.maintenance_on)
  useMetrika()

  useRouteScroll()

  useEffect(() => {
    trackEvent('page_view', { path: location.pathname })
  }, [location.pathname])


  const nativeAuthStep = new URLSearchParams(window.location.search).get('native_auth')
  const pendingNativeAuth = nativeAuthStep ? null : readNativeAuthPending()
  if (nativeAuthStep || pendingNativeAuth) {
    return (
      <NativeAuthBridge
        step={(nativeAuthStep ?? 'done') as 'google' | 'yandex' | 'telegram' | 'done'}
        pending={pendingNativeAuth}
      />
    )
  }

  if (settingsLoading || authLoading) return <PageLoader />
  if (maintenance && !isAdmin) return <MaintenancePage text={settings?.maintenance_text} />

  return (
    <div className="app-frame">
      <OfflineBanner />
      {maintenance && isAdmin && (
        <Link
          to="/admin"
          className="block bg-amber-400 px-4 py-2 text-center text-[15px] font-semibold text-amber-950"
        >
          Включён режим технических работ - посетители видят заглушку. Отключить в админке
        </Link>
      )}
      <div className="sticky top-0 z-40 bg-slate-50/90 backdrop-blur-xl">
        <Header onOpenCity={() => setCityOpen(true)} />
      </div>

      <main className="pb-24 lg:pb-10">
        <Suspense fallback={<PageLoader />}>
                  <Routes>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/apartments"
              element={
                <FeedPage
                  tab="home"
                  property="apartment"
                  title="Квартиры"
                  subtitle="Продажа, аренда на длительный срок и посуточно"
                />
              }
            />
            <Route
              path="/sale"
              element={
                <FeedPage
                  tab="home"
                  deal="sale"
                  property="apartment"
                  title="Продажа квартир"
                  subtitle="Вторичка и новостройки от собственников"
                />
              }
            />
            <Route
              path="/daily"
              element={
                <FeedPage
                  tab="home"
                  deal="rent_daily"
                  property="apartment"
                  title="Квартиры на сутки"
                  subtitle="Посуточная аренда квартир"
                />
              }
            />
            <Route
              path="/long-term"
              element={
                <FeedPage
                  tab="home"
                  deal="rent_long"
                  property="apartment"
                  title="Долгосрочная аренда квартир"
                  subtitle="Квартиры на длительный срок"
                />
              }
            />
            <Route
              path="/houses"
              element={
                <FeedPage
                  tab="home"
                  property="house"
                  title="Дома"
                  subtitle="Продажа, аренда на длительный срок и посуточно"
                />
              }
            />
            <Route
              path="/houses/sale"
              element={
                <FeedPage
                  tab="home"
                  deal="sale"
                  property="house"
                  title="Продажа домов"
                  subtitle="Коттеджи, дома и дачи от собственников"
                />
              }
            />
            <Route
              path="/houses/long-term"
              element={
                <FeedPage
                  tab="home"
                  deal="rent_long"
                  property="house"
                  title="Долгосрочная аренда домов"
                  subtitle="Дома и коттеджи на длительный срок"
                />
              }
            />
            <Route
              path="/houses/daily"
              element={
                <FeedPage
                  tab="home"
                  deal="rent_daily"
                  property="house"
                  title="Дома на сутки"
                  subtitle="Коттеджи, усадьбы и дачи"
                />
              }
            />
            <Route path="/masters" element={<FeedPage tab="masters" />} />
            <Route path="/services" element={<FeedPage tab="services" />} />
            <Route path="/services/vacancies" element={<FeedPage tab="services" jobs />} />
            <Route path="/deals" element={<FeedPage tab="deals" />} />
            <Route path="/cities" element={<CitiesPage />} />
            <Route path="/city/:slug" element={<CityPage />} />
            <Route path="/city/:slug/:tab" element={<CityPage />} />
            <Route path="/city/:slug/:tab/:sub" element={<CityPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/profile/bookmarks" element={<BookmarksPage />} />
            <Route path="/profile/listings" element={<MyListingsPage />} />
            <Route path="/profile/searches" element={<SavedSearchesPage />} />
            <Route path="/profile/messages" element={<MessagesPage />} />
            <Route path="/profile/reports" element={<MyReportsPage />} />
            <Route path="/reports/:id" element={<ReportCasePage />} />
            <Route path="/profile/messages/:kind/:listingId/:peerId" element={<MessageThreadPage />} />
            <Route path="/new" element={<ListingEditor />} />
            <Route path="/edit/:kind/:id" element={<ListingEditor />} />
            <Route path="/listing/:kind/:id/:slug?" element={<ListingPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/seller/:id" element={<SellerPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>

      <SiteFooter />
      <BottomNav />
      <ScrollToTop />
      <MessageNotifications />
      <CitySheet open={cityOpen} onClose={() => setCityOpen(false)} />
    </div>
  )
}

function NotFound() {
  return (
    <div className="px-6 py-16 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <SearchX size={28} />
      </div>
      <h1 className="mt-4 text-[21px] font-extrabold text-slate-900">Страница не найдена</h1>
      <p className="mt-1.5 text-[15px] text-slate-500">Возможно, объявление уже снято с публикации.</p>
      <Link to="/" className="btn-primary mx-auto mt-5 px-5">
        На главную
      </Link>
    </div>
  )
}











export function App() {
  if (!isSupabaseConfigured) {
    return <SetupNotice />
  }

  const base = import.meta.env.BASE_URL
  const basename = base === '/' ? undefined : base.replace(/\/$/, '')

  return (
    <CityProvider>
      <ToastProvider>
        <AuthProvider>
          <BookmarksProvider>
            <BrowserRouter basename={basename}>
              <AppShell />
              <EmailLinkSheet />
            </BrowserRouter>
          </BookmarksProvider>
        </AuthProvider>
      </ToastProvider>
    </CityProvider>
  )
}
