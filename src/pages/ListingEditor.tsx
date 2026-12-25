import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CalendarDays,
  Loader2,
  SearchCheck,
  Percent,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import { CITIES, DISTRICTS, REGIONS, categoriesForTab } from '../lib/constants'
import type { Apartment, ContactSet, LocalDeal, PriceRow, Service } from '../lib/types'
import {
  createListing,
  errorMessage,
  fetchListing,
  type ListingInput,
  type ListingKind,
  updateListing,
} from '../lib/queries'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { PhotoUploader } from '../components/PhotoUploader'
import { Select } from '../components/Select'
import { PriceListEditor } from '../components/PriceListEditor'
import { PortfolioUploader } from '../components/PortfolioUploader'
import { AuthSheet } from '../components/AuthSheet'
import { cn, formatPrice, safeExternalUrl } from '../lib/utils'
import { findDuplicates, type DuplicateHit } from '../lib/duplicates'
import { listingPath } from '../lib/slug'
import { readDraft, writeDraft, type StoredDraft } from '../lib/listingDraft'

const MapPicker = lazy(() => import('../components/MapPicker'))

const KIND_META: Record<ListingKind, { title: string; subtitle: string; icon: typeof Building2; tone: string }> = {
  apartment: {
    title: 'Квартира',
    subtitle: 'Долгосрочная аренда от собственника',
    icon: Building2,
    tone: 'from-brand-500 to-brand-600',
  },
  repair: {
    title: 'Мастер ремонта',
    subtitle: 'Сантехника, электрика, отделка',
    icon: Wrench,
    tone: 'from-emerald-500 to-teal-600',
  },
  service: {
    title: 'Другая услуга',
    subtitle: 'Авто, красота, перевозки, репетиторы',
    icon: Briefcase,
    tone: 'from-violet-500 to-indigo-600',
  },
  deal: {
    title: 'Акция',
    subtitle: 'Скидка заведения или магазина',
    icon: Percent,
    tone: 'from-amber-500 to-orange-600',
  },
}

const VALID_KINDS: ListingKind[] = ['apartment', 'repair', 'service', 'deal']

type Variant = 'rent_long' | 'rent_daily' | 'sale' | 'house' | 'vacancy'

interface Choice {
  key: string
  kind: ListingKind
  variant: Variant | null
  title: string
  subtitle: string
  icon: typeof Building2
  tone: string
}

const CHOICES: Choice[] = [
  { key: 'rent_long', kind: 'apartment', variant: 'rent_long', title: 'Квартира на длительный срок', subtitle: 'Аренда от собственника, помесячно', icon: Building2, tone: 'from-brand-500 to-brand-600' },
  { key: 'rent_daily', kind: 'apartment', variant: 'rent_daily', title: 'Квартира посуточно', subtitle: 'Сутки, выходные, командировка', icon: Building2, tone: 'from-sky-500 to-blue-600' },
  { key: 'sale', kind: 'apartment', variant: 'sale', title: 'Продажа квартиры', subtitle: 'Цена за объект целиком', icon: Building2, tone: 'from-indigo-500 to-violet-600' },
  { key: 'house', kind: 'apartment', variant: 'house', title: 'Аренда дома', subtitle: 'Дом, коттедж, дача', icon: Building2, tone: 'from-teal-500 to-emerald-600' },
  { key: 'repair', kind: 'repair', variant: null, title: 'Мастер ремонта', subtitle: 'Сантехника, электрика, отделка', icon: Wrench, tone: 'from-emerald-500 to-teal-600' },
  { key: 'service', kind: 'service', variant: null, title: 'Услуга', subtitle: 'Авто, красота, перевозки, репетиторы', icon: Briefcase, tone: 'from-violet-500 to-indigo-600' },
  { key: 'vacancy', kind: 'service', variant: 'vacancy', title: 'Вакансия', subtitle: 'Ищу работника или предлагаю работу', icon: Briefcase, tone: 'from-slate-600 to-slate-800' },
  { key: 'deal', kind: 'deal', variant: null, title: 'Акция', subtitle: 'Скидка заведения или магазина', icon: Percent, tone: 'from-amber-500 to-orange-600' },
]

interface FormState {
  title: string
  city: string
  address: string
  district: string
  category: string
  rooms: string
  price: string
  priceUnit: string
  priceList: PriceRow[]
  area: string
  floor: string
  totalFloors: string
  experienceYears: string
  placeName: string
  websiteUrl: string
  discount: string
  validUntil: string
  description: string
  photos: string[]
  contactName: string
  phone: string
  telegram: string
  viber: string
  instagram: string
  email: string
  whatsapp: string
  autoReply: string
  lat: number | null
  lng: number | null
}

const EMPTY_FORM: FormState = {
  title: '',
  city: '',
  address: '',
  district: '',
  category: '',
  rooms: '',
  price: '',
  priceUnit: 'month',
  priceList: [],
  area: '',
  floor: '',
  totalFloors: '',
  experienceYears: '',
  placeName: '',
  websiteUrl: '',
  discount: '',
  validUntil: '',
  description: '',
  photos: [],
  contactName: '',
  phone: '',
  telegram: '',
  viber: '',
  instagram: '',
  email: '',
  whatsapp: '',
  autoReply: '',
  lat: null,
  lng: null,
}

// Черновик объявления: браузер выгружает вкладку, когда человек уходит за фото или в другой раздел.
const DRAFT_KEY = 'avizo.listingDraft.v1'

type ListingDraft = StoredDraft<FormState>

function readListingDraft(): ListingDraft | null {
  return readDraft<FormState>(DRAFT_KEY, {
    allowedKinds: VALID_KINDS,
    empty: EMPTY_FORM,
    normalize: (form) => ({
      ...form,
      photos: Array.isArray(form.photos) ? form.photos.filter((photo) => typeof photo === 'string') : [],
      lat: typeof form.lat === 'number' ? form.lat : null,
      lng: typeof form.lng === 'number' ? form.lng : null,
    }),
  })
}

function writeListingDraft(draft: ListingDraft | null) {
  writeDraft(DRAFT_KEY, draft)
}

function num(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value.replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

function formFromItem(kind: ListingKind, item: Apartment | Service | LocalDeal): FormState {
  const contacts = {
    contactName: item.contact_name ?? '',
    phone: item.contact_phone ?? '',
    telegram: item.contact_telegram ?? '',
    viber: item.contact_viber ?? '',
    instagram: item.contact_instagram ?? '',
    email: item.contact_email ?? '',
    whatsapp: item.contact_whatsapp ?? '',
  }
  const autoReply = (item as { auto_reply?: string | null }).auto_reply ?? ''
  const point = { lat: item.lat ?? null, lng: item.lng ?? null }
  const base: FormState = {
    ...EMPTY_FORM,
    title: item.title,
    city: item.city,
    address: item.address ?? '',
    description: item.description,
    photos: item.photos ?? [],
    autoReply,
    ...point,
    ...contacts,
  }
  if (kind === 'apartment') {
    const apartment = item as Apartment
    return {
      ...base,
      district: apartment.district ?? '',
      rooms: apartment.rooms === null ? '' : String(apartment.rooms),
      price: String(apartment.price ?? ''),
      priceUnit: apartment.price_unit,
      area: apartment.area === null ? '' : String(apartment.area),
      floor: apartment.floor === null ? '' : String(apartment.floor),
      totalFloors: apartment.total_floors === null ? '' : String(apartment.total_floors),
    }
  }
  if (kind === 'deal') {
    const deal = item as LocalDeal
    return {
      ...base,
      category: deal.category,
      placeName: deal.place_name ?? '',
      websiteUrl: deal.website_url ?? '',
      discount: deal.discount ?? '',
      validUntil: deal.valid_until ?? '',
    }
  }
  const service = item as Service
  return {
    ...base,
    category: service.category,
    price: service.price_from === null ? '' : String(service.price_from),
    priceUnit: service.price_unit,
    priceList: Array.isArray(service.price_list) ? service.price_list : [],
    experienceYears: service.experience_years === null ? '' : String(service.experience_years),
  }
}

export function ListingEditor() {
  const navigate = useNavigate()
  const params = useParams<{ kind?: string; id?: string }>()
  const [searchParams] = useSearchParams()
  const { user, profile, loading: authLoading } = useAuth()
  const { show } = useToast()

  const editId = params.id
  const paramKind = params.kind ?? searchParams.get('kind')
  const initialKind = VALID_KINDS.includes(paramKind as ListingKind) ? (paramKind as ListingKind) : null

  const [kind, setKind] = useState<ListingKind | null>(initialKind)
  const [variant, setVariant] = useState<Variant | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [dupes, setDupes] = useState<DuplicateHit[] | null>(null)
  const skipDupeCheck = useRef(false)
  const [loadingItem, setLoadingItem] = useState(Boolean(editId))
  const [authOpen, setAuthOpen] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [draft] = useState(() => readListingDraft())
  const draftRef = useRef<ListingDraft | null>(draft)
  const [draftRestored, setDraftRestored] = useState(false)

  // Черновик подходит только тому же разделу: чужие поля в форму не подставляем.
  useEffect(() => {
    if (editId || !kind || draftRestored) return
    const saved = draftRef.current
    if (!saved || saved.kind !== kind || saved.variant !== variant) return
    setForm(saved.form)
    setDraftRestored(true)
    show('Черновик восстановлен', 'success')
  }, [editId, kind, variant, draftRestored, show])

  const latestRef = useRef<ListingDraft | null>(null)

  useEffect(() => {
    if (editId || !kind) return
    const filled = Boolean(
      form.title.trim() ||
        form.description.trim() ||
        form.photos.length ||
        form.phone.trim() ||
        form.telegram.trim() ||
        form.email.trim() ||
        form.whatsapp.trim() ||
        form.viber.trim() ||
        form.instagram.trim(),
    )
    if (!filled) {
      latestRef.current = null
      return
    }
    const next: ListingDraft = { kind, variant, form, savedAt: Date.now() }
    latestRef.current = next
    const timer = setTimeout(() => {
      draftRef.current = next
      writeListingDraft(next)
    }, 600)
    return () => clearTimeout(timer)
  }, [editId, kind, variant, form])

  // Браузер может убрать вкладку из памяти в любой момент: дописываем черновик сразу.
  useEffect(() => {
    const flush = () => {
      const pending = latestRef.current
      if (!pending) return
      draftRef.current = pending
      writeListingDraft(pending)
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
      flush()
    }
  }, [])

  const clearDraft = () => {
    latestRef.current = null
    draftRef.current = null
    writeListingDraft(null)
    setDraftRestored(false)
    setForm({ ...EMPTY_FORM, contactName: form.contactName, city: form.city })
    show('Черновик очищен', 'success')
  }

  useEffect(() => {
    if (!kind || kind === 'apartment' || kind === 'deal') return
    setForm((prev) => (prev.priceUnit === 'month' ? { ...prev, priceUnit: 'job' } : prev))
  }, [kind])

  useEffect(() => {
    if (!user) return
    setForm((prev) => ({
      ...prev,
      contactName: prev.contactName || profile?.full_name || '',
      city: prev.city || (CITIES as readonly string[])[1] || '',
    }))
  }, [user, profile])

  useEffect(() => {
    if (!editId || !kind) return
    let active = true
    setLoadingItem(true)
    fetchListing(kind, editId)
      .then((item) => {
        if (!active || !item) return
        setForm(formFromItem(kind, item))
        if (kind === 'apartment') {
          const flat = item as { deal_type?: string; property_type?: string }
          setVariant(
            flat.property_type === 'house'
              ? 'house'
              : flat.deal_type === 'sale'
                ? 'sale'
                : flat.deal_type === 'rent_daily'
                  ? 'rent_daily'
                  : 'rent_long',
          )
        } else if (kind === 'service' && (item as { is_job?: boolean }).is_job) {
          setVariant('vacancy')
        }
      })
      .catch((error) => {
        if (active) setLoadError(errorMessage(error))
      })
      .finally(() => {
        if (active) setLoadingItem(false)
      })
    return () => {
      active = false
    }
  }, [editId, kind])

  const categories = useMemo(() => {
    if (!kind) return []
    const tab = kind === 'repair' ? 'masters' : kind === 'service' ? 'services' : kind === 'deal' ? 'deals' : 'home'
    return categoriesForTab(tab)
  }, [kind])

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const validate = (): boolean => {
    const next: Record<string, string> = {}
    if (form.title.trim().length < 5) next.title = 'Минимум 5 символов'
    if (!form.city) next.city = 'Выберите город'
    if (kind === 'apartment' && (!num(form.price) || Number(num(form.price)) <= 0)) {
      next.price = 'Укажите цену аренды'
    }
    if (kind === 'deal' && !form.placeName.trim() && !form.websiteUrl.trim()) {
      next.placeName = 'Укажите заведение или ссылку на сайт'
    }
    if (form.websiteUrl.trim() && !safeExternalUrl(form.websiteUrl)) {
      next.websiteUrl = 'Ссылка должна начинаться с https://'
    }
    if (
      kind !== 'deal' &&
      !form.phone.trim() &&
      !form.telegram.trim() &&
      !form.viber.trim() &&
      !form.instagram.trim() &&
      !form.email.trim() &&
      !form.whatsapp.trim()
    ) {
      next.phone = 'Нужен хотя бы один контакт: телефон, Telegram, Viber, Instagram, email или WhatsApp'
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Проверьте адрес почты'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async () => {
    if (!user) {
      setAuthOpen(true)
      return
    }
    if (!kind || !validate()) {
      show('Проверьте заполнение формы', 'error')
      return
    }
    if (!editId && kind === 'apartment' && dupes === null && !skipDupeCheck.current) {
      try {
        const hits = await findDuplicates({
          city: form.city,
          price: num(form.price),
          rooms: num(form.rooms),
          area: num(form.area),
        })
        const strong = hits.filter((hit) => hit.similarity >= 60).slice(0, 3)
        if (strong.length) {
          setDupes(strong)
          return
        }
      } catch {
        // Похожие объявления — подсказка, а не запрет: сбой сети не мешает публикации.
      }
    }
    await save()
  }

  const save = async () => {
    if (!kind || !user) return
    const contacts: ContactSet = {
      contact_name: form.contactName.trim() || null,
      contact_phone: form.phone.trim() || null,
      contact_telegram: form.telegram.trim() || null,
      contact_viber: form.viber.trim() || null,
      contact_instagram: form.instagram.trim() || null,
      contact_email: form.email.trim() || null,
      contact_whatsapp: form.whatsapp.trim() || null,
    }
    const payload: ListingInput = {
      kind,
      title: form.title,
      description: form.description,
      city: form.city,
      district: form.district,
      address: form.address,
      placeName: form.placeName,
      websiteUrl: form.websiteUrl,
      category: form.category || categories[0]?.value,
      rooms: kind === 'apartment' ? num(form.rooms) : null,
      price: num(form.price),
      priceList: form.priceList,
      priceUnit:
        kind === 'apartment'
          ? variant === 'sale'
            ? 'total'
            : variant === 'rent_daily'
              ? 'day'
              : 'month'
          : form.priceUnit,
      dealType: variant === 'sale' ? 'sale' : variant === 'rent_daily' ? 'rent_daily' : kind === 'apartment' ? 'rent_long' : undefined,
      propertyType: variant === 'house' ? 'house' : kind === 'apartment' ? 'apartment' : undefined,
      isJob: variant === 'vacancy' ? true : undefined,
      area: num(form.area),
      floor: num(form.floor),
      totalFloors: num(form.totalFloors),
      experienceYears: num(form.experienceYears),
      discount: form.discount,
      validUntil: form.validUntil || null,
      photos: form.photos,
      contacts,
      autoReply: form.autoReply,
      lat: form.lat,
      lng: form.lng,
    }

    setSaving(true)
    try {
      if (editId) {
        await updateListing(editId, payload, user.id)
        show('Объявление обновлено', 'success')
      } else {
        await createListing(payload, user.id)
        latestRef.current = null
        draftRef.current = null
        writeListingDraft(null)
        setDraftRestored(false)
        show('Объявление опубликовано', 'success')
      }
      navigate('/profile/listings')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (authLoading) {
    return (
      <div className="grid place-items-center py-24 text-slate-400">
        <Loader2 size={24} className="animate-spin" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-[880px] px-4 py-10 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-600">
          <Building2 size={26} />
        </div>
        <h1 className="mt-4 text-[20px] font-bold text-slate-900">Войдите, чтобы разместить объявление</h1>
        <p className="mx-auto mt-1.5 max-w-[280px] text-[15px] text-slate-500">
          Публикация бесплатна. Понадобится аккаунт, чтобы управлять объявлениями.
        </p>
        <button type="button" onClick={() => setAuthOpen(true)} className="btn-primary mx-auto mt-5 px-6">
          Войти или зарегистрироваться
        </button>
        <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
      </div>
    )
  }

  if (profile?.blocked_at) {
    return (
      <div className="mx-auto w-full max-w-[520px] px-4 py-12 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert size={26} />
        </div>
        <h1 className="mt-4 text-[20px] font-bold text-slate-900">Аккаунт заблокирован</h1>
        <p className="mx-auto mt-1.5 max-w-[320px] text-[15px] leading-relaxed text-slate-500">
          Причина: {profile.blocked_reason ?? 'нарушение правил'}. Подать объявление нельзя. Если это ошибка,
          напишите на sergeishuleiko@gmail.com.
        </p>
        <button type="button" onClick={() => navigate('/profile')} className="btn-soft mx-auto mt-5 px-5">
          В профиль
        </button>
      </div>
    )
  }

  if (!kind) {
    return (
      <div className="mx-auto w-full max-w-[880px] px-4 pt-4 lg:px-6">
        <h1 className="text-[24px] font-extrabold tracking-tight text-slate-900">Что разместим?</h1>
        <p className="mt-0.5 text-[14.5px] text-slate-500">Выберите раздел - публикация займёт пару минут</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {CHOICES.map((choice) => {
            const meta = choice
            const Icon = meta.icon
            return (
              <button
                key={choice.key}
                type="button"
                onClick={() => {
                  setKind(choice.kind)
                  setVariant(choice.variant)
                  if (choice.kind === 'apartment') {
                    update('priceUnit', choice.variant === 'rent_daily' ? 'day' : choice.variant === 'sale' ? 'total' : 'month')
                  }
                }}
                className="card flex flex-col items-start gap-3 p-4 text-left transition active:scale-[.98]"
              >
                <span className={cn('grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br text-white', meta.tone)}>
                  <Icon size={20} />
                </span>
                <span>
                  <span className="block text-[16px] font-bold text-slate-900">{meta.title}</span>
                  <span className="mt-0.5 block text-[13.5px] leading-snug text-slate-500">{meta.subtitle}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="mx-auto w-full max-w-[880px] px-4 py-10 text-center">
        <p className="text-[16px] font-semibold text-slate-800">Не удалось загрузить объявление</p>
        <p className="mt-1 text-[14.5px] text-slate-500">{loadError}</p>
        <button type="button" onClick={() => navigate('/profile/listings')} className="btn-ghost mx-auto mt-4 px-5">
          Назад
        </button>
      </div>
    )
  }

  if (loadingItem) {
    return (
      <div className="grid place-items-center py-24 text-slate-400">
        <Loader2 size={24} className="animate-spin" />
      </div>
    )
  }

  const meta = KIND_META[kind]
  const districts = DISTRICTS[form.city] ?? []

  return (
    <div className="mx-auto w-full max-w-[880px] px-4 pt-3 lg:px-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (!editId) {
              setKind(null)
              setVariant(null)
              setErrors({})
              return
            }
            navigate(-1)
          }}
          aria-label="Назад"
          className="grid h-9 w-9 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5"
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="text-[20px] font-extrabold leading-tight tracking-tight text-slate-900">
            {editId ? 'Редактирование' : 'Новое объявление'}
          </h1>
          <p className="text-[13.5px] text-slate-500">{meta.title}</p>
        </div>
      </div>

      {draftRestored && !editId && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
          <span className="text-[13.5px] leading-snug text-slate-600">
            Восстановили черновик. Дальше он сохраняется сам.
          </span>
          <button type="button" onClick={clearDraft} className="shrink-0 text-[13.5px] font-semibold text-brand-600">
            Очистить
          </button>
        </div>
      )}

      <div className="mt-4 space-y-3.5">
        <FormSection title="Основное">
          <Field label="Заголовок" error={errors.title}>
            <input
              value={form.title}
              onChange={(event) => update('title', event.target.value.slice(0, 120))}
              placeholder={
                kind === 'apartment'
                  ? '2-комнатная квартира у метро'
                  : kind === 'deal'
                    ? 'Скидка 20% на кофе'
                    : 'Опытный сантехник - выезд за 30 минут'
              }
              className="field"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Город" error={errors.city}>
              <Select
                value={form.city}
                onChange={(city) => update('city', city)}
                placeholder="Выберите"
                groups={REGIONS.map((region) => ({
                  label: region.label,
                  options: region.cities.map((city) => ({ value: city, label: city })),
                }))}
              />
            </Field>
            {kind === 'apartment' ? (
              <Field label="Район">
                {districts.length ? (
                  <Select
                    value={form.district}
                    onChange={(district) => update('district', district)}
                    placeholder="Не указан"
                    options={districts.map((district) => ({ value: district, label: district }))}
                  />
                ) : (
                  <input
                    value={form.district}
                    onChange={(event) => update('district', event.target.value)}
                    placeholder="Район"
                    className="field"
                  />
                )}
              </Field>
            ) : (
              <Field label="Категория">
                <Select
                  value={form.category}
                  onChange={(category) => update('category', category)}
                  options={categories.map((category) => ({ value: category.value, label: category.label }))}
                />
              </Field>
            )}
          </div>

          {kind === 'deal' ? (
            <>
              <Field label="Заведение" error={errors.placeName}>
                <input
                  value={form.placeName}
                  onChange={(event) => update('placeName', event.target.value)}
                  placeholder="Название кафе, салона, магазина"
                  className="field"
                />
              </Field>
              <Field label="Сайт заведения (необязательно)" error={errors.websiteUrl}>
                <input
                  value={form.websiteUrl}
                  onChange={(event) => update('websiteUrl', event.target.value)}
                  inputMode="url"
                  placeholder="https://example.by"
                  className="field"
                />
              </Field>
            </>
          ) : (
            <Field label="Адрес или ориентир">
              <input
                value={form.address}
                onChange={(event) => update('address', event.target.value)}
                placeholder="Улица, дом (можно скрыть точный адрес)"
                className="field"
              />
            </Field>
          )}
        </FormSection>

        <FormSection title={kind === 'apartment' ? 'Параметры квартиры' : 'Условия'}>
          {kind === 'apartment' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Комнат">
                  <Select
                    value={form.rooms}
                    onChange={(rooms) => update('rooms', rooms)}
                    options={[
                      { value: '', label: 'Не указано' },
                      { value: '0', label: 'Студия' },
                      ...[1, 2, 3, 4, 5].map((room) => ({ value: String(room), label: String(room) })),
                    ]}
                  />
                </Field>
                <Field label="Площадь, м²">
                  <input
                    value={form.area}
                    onChange={(event) => update('area', event.target.value.replace(/[^\d.,]/g, ''))}
                    inputMode="decimal"
                    placeholder="54"
                    className="field"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Этаж">
                  <input
                    value={form.floor}
                    onChange={(event) => update('floor', event.target.value.replace(/[^\d]/g, ''))}
                    inputMode="numeric"
                    placeholder="5"
                    className="field"
                  />
                </Field>
                <Field label="Этажей в доме">
                  <input
                    value={form.totalFloors}
                    onChange={(event) => update('totalFloors', event.target.value.replace(/[^\d]/g, ''))}
                    inputMode="numeric"
                    placeholder="9"
                    className="field"
                  />
                </Field>
              </div>
            </>
          )}

          {kind !== 'deal' && (
            <div className="grid grid-cols-[1fr_1.15fr] gap-3">
              <Field label={kind === 'apartment' ? 'Цена' : 'Цена от'} error={errors.price}>
                <input
                  value={form.price}
                  onChange={(event) => update('price', event.target.value.replace(/[^\d]/g, ''))}
                  inputMode="numeric"
                  placeholder="1200"
                  className="field"
                />
              </Field>
              <Field label="Единица">
                {kind === 'apartment' && variant === 'sale' ? (
                  <div className="field flex items-center text-slate-500">BYN, за объект</div>
                ) : (
                <Select
                  value={form.priceUnit}
                  onChange={(priceUnit) => update('priceUnit', priceUnit)}
                  options={
                    kind === 'apartment'
                      ? [
                          { value: 'month', label: 'BYN / месяц' },
                          { value: 'day', label: 'BYN / сутки' },
                        ]
                      : [
                          { value: 'job', label: 'BYN / работа' },
                          { value: 'hour', label: 'BYN / час' },
                          { value: 'm2', label: 'BYN / м²' },
                          { value: 'visit', label: 'BYN / выезд' },
                          { value: 'day', label: 'BYN / день' },
                        ]
                  }
                />
                )}
              </Field>
            </div>
          )}

          {(kind === 'repair' || kind === 'service') && variant !== 'vacancy' && (
            <Field label="Прайс-лист">
              <PriceListEditor value={form.priceList} onChange={(rows) => update('priceList', rows)} />
            </Field>
          )}

          {(kind === 'repair' || kind === 'service') && (
            <Field label="Опыт работы, лет">
              <input
                value={form.experienceYears}
                onChange={(event) => update('experienceYears', event.target.value.replace(/[^\d]/g, ''))}
                inputMode="numeric"
                placeholder="5"
                className="field"
              />
            </Field>
          )}

          {kind === 'deal' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Скидка">
                <input
                  value={form.discount}
                  onChange={(event) => update('discount', event.target.value.slice(0, 40))}
                  placeholder="-20% или 2 по цене 1"
                  className="field"
                />
              </Field>
              <Field label="Действует до">
                <input
                  type="date"
                  value={form.validUntil}
                  onChange={(event) => update('validUntil', event.target.value)}
                  className="field"
                />
              </Field>
            </div>
          )}
        </FormSection>

        <FormSection title="Фотографии">
          <PhotoUploader userId={user.id} photos={form.photos} onChange={(photos) => update('photos', photos)} />
        </FormSection>

        {kind === 'repair' && editId && (
          <FormSection title="Примеры работ">
            <PortfolioUploader serviceId={editId} userId={user.id} />
          </FormSection>
        )}

        <FormSection title="Описание">
          <Field label="Расскажите подробнее">
            <textarea
              value={form.description}
              onChange={(event) => update('description', event.target.value.slice(0, 4000))}
              rows={5}
              placeholder={
                kind === 'apartment'
                  ? 'Что важно знать: мебель, техника, условия, заезд, коммунальные…'
                  : 'Опишите услугу, опыт, условия работы и что входит в стоимость'
              }
              className="field resize-none"
            />
          </Field>
          <p className="text-right text-[13px] text-slate-400">{form.description.length}/4000</p>
        </FormSection>

        <FormSection title="Точка на карте" hint="Необязательно">
          <p className="-mt-1 text-[13.5px] leading-snug text-slate-400">
            Покажите примерно, где находится объект. Точный адрес видят только те, кому вы его сообщите.
          </p>
          <Suspense fallback={<div className="h-[240px] animate-pulse rounded-xl bg-slate-100" />}>
            <MapPicker
              value={form.lat !== null && form.lng !== null ? { lat: form.lat, lng: form.lng } : null}
              city={form.city}
              onChange={(point) =>
                setForm((prev) => ({ ...prev, lat: point?.lat ?? null, lng: point?.lng ?? null }))
              }
            />
          </Suspense>
        </FormSection>

        <FormSection title="Автоответ" hint="Необязательно">
          <Field label="Ответ на первое сообщение">
            <textarea
              value={form.autoReply}
              onChange={(event) => update('autoReply', event.target.value.slice(0, 600))}
              rows={3}
              placeholder="Например: Здравствуйте! Квартира свободна, могу показать сегодня после 18:00."
              className="field resize-none text-[15.5px]"
            />
          </Field>
          <p className="text-[13.5px] leading-snug text-slate-400">
            Отправим автоматически, когда вам впервые напишут по этому объявлению. Дальше отвечаете сами.
          </p>
        </FormSection>

        <FormSection title="Контакты">
          <p className="text-[13.5px] leading-snug text-slate-400">
            Нужен хотя бы один способ связи: телефон, Telegram, Viber, Instagram, email или WhatsApp. Без
            контактов объявление не опубликуется.
          </p>
          <Field label="Имя">
            <input
              value={form.contactName}
              onChange={(event) => update('contactName', event.target.value)}
              placeholder="Как к вам обращаться"
              className="field"
            />
          </Field>
          <Field label="Телефон" error={errors.phone}>
            <input
              value={form.phone}
              onChange={(event) => update('phone', event.target.value)}
              inputMode="tel"
              placeholder="+375 29 000-00-00"
              className="field"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Telegram">
              <input
                value={form.telegram}
                onChange={(event) => update('telegram', event.target.value)}
                placeholder="@username"
                className="field"
              />
            </Field>
            <Field label="Viber">
              <input
                value={form.viber}
                onChange={(event) => update('viber', event.target.value)}
                placeholder="+375…"
                className="field"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Instagram">
              <input
                value={form.instagram}
                onChange={(event) => update('instagram', event.target.value)}
                placeholder="@profile"
                className="field"
              />
            </Field>
            <Field label="WhatsApp" error={errors.whatsapp}>
              <input
                value={form.whatsapp}
                onChange={(event) => update('whatsapp', event.target.value)}
                inputMode="tel"
                placeholder="+375…"
                className="field"
              />
            </Field>
          </div>
          <Field label="Email" error={errors.email}>
            <input
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              inputMode="email"
              placeholder="mail@example.com"
              className="field"
            />
          </Field>
        </FormSection>

        <div className="rounded-xl bg-slate-100/70 px-3.5 py-3 text-[13.5px] leading-relaxed text-slate-500">
          Публикуя объявление, вы подтверждаете достоверность данных. VIP-продвижение и модерация - через
          администратора сервиса.
        </div>

        {dupes && dupes.length > 0 && (
          <div className="rounded-xl bg-amber-50 p-3.5 ring-1 ring-amber-200">
            <p className="flex items-center gap-1.5 text-[14.5px] font-bold text-amber-900">
              <SearchCheck size={15} />
              Похоже, такое объявление уже есть
            </p>
            <ul className="mt-2 space-y-1.5">
              {dupes.map((hit) => (
                <li key={hit.id} className="flex items-center gap-2">
                  <Link
                    to={listingPath('apartment', hit.id, hit.title)}
                    target="_blank"
                    className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-amber-900 underline decoration-amber-300"
                  >
                    {hit.title} · {formatPrice(hit.price, 'в месяц')}
                  </Link>
                  <span className="chip shrink-0 bg-white font-semibold text-amber-700">{hit.similarity}% похоже</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] leading-relaxed text-amber-800">
              Если это ваше объявление, отредактируйте его вместо новой публикации: в поиске не будет двух
              одинаковых.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  skipDupeCheck.current = true
                  setDupes([])
                  void save()
                }}
                className="rounded-xl bg-white px-3 py-2 text-[13.5px] font-semibold text-amber-900 ring-1 ring-amber-300 disabled:opacity-50"
              >
                Всё равно опубликовать
              </button>
              <button
                type="button"
                onClick={() => setDupes(null)}
                className="px-1 py-2 text-[13.5px] font-semibold text-amber-700/80"
              >
                Проверить заново
              </button>
            </div>
          </div>
        )}

        <button type="button" onClick={() => void handleSubmit()} disabled={saving} className="btn-primary w-full">
          {saving ? <Loader2 size={18} className="animate-spin" /> : null}
          {editId ? 'Сохранить изменения' : 'Опубликовать бесплатно'}
        </button>

        <div className="flex items-center justify-center gap-1.5 pb-2 text-[13px] text-slate-400">
          <CalendarDays size={12} />
          Публикация занимает меньше минуты
        </div>
      </div>

      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  )
}

function FormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="mb-3 flex items-center gap-2 text-[15px] font-bold uppercase tracking-wide text-slate-400">
        {title}
        {hint && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[12px] font-semibold normal-case text-slate-500">{hint}</span>}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-[13.5px] font-medium text-rose-500">{error}</span>}
    </label>
  )
}
