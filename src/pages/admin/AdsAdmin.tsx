import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Megaphone,
  MousePointerClick,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import { Sheet } from '../../components/ui/Sheet'
import { RowSkeleton } from '../../components/ui/Skeleton'
import { ALL_CITIES, REGIONS } from '../../lib/constants'
import { Select } from '../../components/Select'
import {
  createAd,
  deleteAd,
  errorMessage,
  bannerHtmlOf,
  bannerSlotOf,
  fetchAdsAdmin,
  toggleAd,
  updateAd,
  uploadListingImage,
} from '../../lib/queries'
import type { Ad, BannerSlot, TabKey } from '../../lib/types'
import { cn, formatDateShort } from '../../lib/utils'
import { TAB_LABELS, MiniStat } from './shared'

const SLOT_TITLES: Record<BannerSlot, string> = {
  top: 'Баннер сверху',
  feed: 'Баннер в ленте',
  bottom: 'Баннер под лентой',
  side: 'Баннер сбоку',
}


export function AdsAdmin() {
  const { user } = useAuth()
  const { show } = useToast()
  const [ads, setAds] = useState<Ad[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Ad | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setAds(await fetchAdsAdmin())
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setLoading(false)
    }
  }, [show])

  useEffect(() => {
    void load()
  }, [load])

  const stats = useMemo(() => {
    const active = ads.filter((ad) => ad.is_active).length
    const clicks = ads.reduce((sum, ad) => sum + ad.clicks, 0)
    const banners = ads.filter((ad) => bannerSlotOf(ad)).length
    return { active, clicks, banners, stories: ads.filter((ad) => ad.ad_type === 'story' && !bannerSlotOf(ad)).length }
  }, [ads])

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <MiniStat label="Активных" value={stats.active} icon={<Megaphone size={14} />} />
        <MiniStat label="Сторис" value={stats.stories} icon={<Sparkles size={14} />} />
        <MiniStat label="Баннеров" value={stats.banners} icon={<ImagePlus size={14} />} />
        <MiniStat label="Клики" value={stats.clicks} icon={<MousePointerClick size={14} />} />
      </div>

      <button
        type="button"
        onClick={() => {
          setEditing(null)
          setFormOpen(true)
        }}
        className="btn-primary mt-3 w-full"
      >
        <Plus size={17} />
        Создать рекламу или баннер
      </button>

      <div className="mt-3.5 space-y-2.5">
        {loading ? (
          <RowSkeleton count={3} />
        ) : ads.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-[15px] text-slate-400">
            Рекламы пока нет. Создайте сторис, карточку в ленту или баннер.
          </p>
        ) : (
          ads.map((ad) => {
            const expired = ad.expires_at ? new Date(ad.expires_at).getTime() < Date.now() : false
            return (
              <div key={ad.id} className="card p-3">
                <div className="flex gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {ad.image_url ? (
                      <img src={ad.image_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="grid h-full w-full place-items-center bg-amber-50 text-amber-500">
                        <Megaphone size={20} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-[15px] font-semibold text-slate-900">{ad.title}</p>
                      <span
                        className={cn(
                          'chip shrink-0',
                          bannerSlotOf(ad)
                            ? 'bg-amber-50 text-amber-700'
                            : ad.ad_type === 'story'
                              ? 'bg-fuchsia-50 text-fuchsia-600'
                              : 'bg-brand-50 text-brand-700',
                        )}
                      >
                        {(() => {
                          const slot = bannerSlotOf(ad)
                          if (slot) return SLOT_TITLES[slot]
                          return ad.ad_type === 'story' ? 'Сторис' : 'Лента'
                        })()}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-slate-500">
                      {ad.city}
                      {ad.ad_type === 'feed' && !bannerSlotOf(ad) && ad.target_tab !== 'all'
                        ? ` · вкладка «${TAB_LABELS[ad.target_tab]}»`
                        : ''}
                      {bannerHtmlOf(ad) ? ' · HTML-код' : ''}
                      {ad.expires_at ? ` · до ${formatDateShort(ad.expires_at)}` : ' · бессрочно'}
                    </p>
                    <div className="mt-1.5 flex items-center gap-3 text-[13px] text-slate-500">
                      <span className="flex items-center gap-1">
                        <MousePointerClick size={12} />
                        {ad.clicks} кликов
                      </span>
                      {!ad.is_active && <span className="text-slate-400">выключена</span>}
                      {expired && <span className="text-rose-500">истекла</span>}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyId === ad.id}
                    onClick={() => {
                      setEditing(ad)
                      setFormOpen(true)
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1.5 text-[13.5px] font-semibold text-brand-700"
                  >
                    <Pencil size={13} />
                    Изменить
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ad.id}
                    onClick={async () => {
                      setBusyId(ad.id)
                      try {
                        await toggleAd(ad.id, !ad.is_active)
                        await load()
                        show(ad.is_active ? 'Реклама выключена' : 'Реклама включена', 'success')
                      } catch (error) {
                        show(errorMessage(error), 'error')
                      } finally {
                        setBusyId(null)
                      }
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[13.5px] font-semibold text-slate-600"
                  >
                    {ad.is_active ? <EyeOff size={13} /> : <Eye size={13} />}
                    {ad.is_active ? 'Выключить' : 'Включить'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ad.id}
                    onClick={async () => {
                      if (!window.confirm(`Удалить рекламу «${ad.title}»?`)) return
                      setBusyId(ad.id)
                      try {
                        await deleteAd(ad.id)
                        await load()
                        show('Реклама удалена', 'success')
                      } catch (error) {
                        show(errorMessage(error), 'error')
                      } finally {
                        setBusyId(null)
                      }
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[13.5px] font-semibold text-rose-600"
                  >
                    <Trash2 size={13} />
                    Удалить
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      <AdFormSheet
        open={formOpen}
        ad={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        userId={user?.id ?? ''}
        onSaved={async () => {
          setFormOpen(false)
          await load()
        }}
      />
    </div>
  )
}

export function AdFormSheet({
  open,
  ad,
  onClose,
  userId,
  onSaved,
}: {
  open: boolean
  ad?: Ad | null
  onClose: () => void
  userId: string
  onSaved: () => Promise<void>
}) {
  const { show } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [type, setType] = useState<'story' | 'feed' | 'banner'>('story')
  const [slot, setSlot] = useState<BannerSlot>('top')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [city, setCity] = useState<string>('Вся Беларусь')
  const [targetTab, setTargetTab] = useState<TabKey | 'all'>('all')
  const [link, setLink] = useState('')
  const [days, setDays] = useState('14')
  const [image, setImage] = useState<string | null>(null)
  const [imageLink, setImageLink] = useState('')
  const [mode, setMode] = useState<'image' | 'html'>('image')
  const [htmlCode, setHtmlCode] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const bannerSlot = ad ? bannerSlotOf(ad) : null
    const bannerHtml = ad ? bannerHtmlOf(ad) : null
    setType(ad ? (bannerSlot ? 'banner' : ad.ad_type) : 'story')
    setSlot(bannerSlot ?? 'top')
    setMode(bannerHtml ? 'html' : 'image')
    setHtmlCode(bannerHtml ?? '')
    setTitle(ad?.title ?? '')
    setDescription(ad && !bannerHtml ? ad.description : '')
    setCity(ad?.city ?? 'Вся Беларусь')
    setTargetTab(ad?.ad_type === 'feed' ? ad.target_tab : 'all')
    setLink(ad?.link_url ?? '')
    setDays(
      ad?.expires_at
        ? String(Math.max(0, Math.ceil((new Date(ad.expires_at).getTime() - Date.now()) / 86400000)))
        : ad
          ? '0'
          : '14',
    )
    setImage(ad?.image_url ?? null)
    setImageLink('')
  }, [open, ad])

  const upload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      setImage(await uploadListingImage(file, userId))
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setUploading(false)
    }
  }

  const submit = async () => {
    const bannerHtml = type === 'banner' && mode === 'html' ? htmlCode.trim() : ''
    if (type === 'banner' && mode === 'image' && !image) {
      show('Добавьте картинку баннера', 'error')
      return
    }
    if (type === 'banner' && mode === 'html' && !bannerHtml) {
      show('Вставьте HTML-код баннера', 'error')
      return
    }
    if (type !== 'banner' && title.trim().length < 2) {
      show('Укажите заголовок', 'error')
      return
    }
    setSaving(true)
    try {
      const payload = {
        title: type === 'banner' ? title.trim() || 'Реклама' : title,
        description,
        image_url: image,
        ad_type: (type === 'feed' ? 'feed' : 'story') as 'feed' | 'story',
        target_tab: targetTab,
        banner_slot: type === 'banner' ? slot : null,
        html: bannerHtml || null,
        city,
        link_url: link.trim() || null,
        days: Number(days) || 0,
      }
      if (ad) await updateAd(ad.id, payload)
      else await createAd(payload, userId)
      show(ad ? 'Реклама обновлена' : 'Реклама создана', 'success')
      await onSaved()
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={ad ? 'Изменить рекламу' : 'Новая реклама'}
      subtitle={type === 'banner' ? 'Баннер над лентой, в ленте, под лентой или в левой колонке' : 'Сторис или нативная карточка в ленте'}
      footer={
        <button type="button" onClick={() => void submit()} disabled={saving} className="btn-primary w-full">
          {saving && <Loader2 size={17} className="animate-spin" />}
          {ad ? 'Сохранить' : 'Создать'}
        </button>
      }
    >
      <div className="space-y-3.5 px-5 pb-6">
        <div>
          <span className="label">Тип</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('story')}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-[15px] font-semibold transition',
                type === 'story' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600',
              )}
            >
              Сторис
            </button>
            <button
              type="button"
              onClick={() => setType('feed')}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-[15px] font-semibold transition',
                type === 'feed' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600',
              )}
            >
              Карточка в ленте
            </button>
            <button
              type="button"
              onClick={() => setType('banner')}
              className={cn(
                'col-span-2 rounded-xl border px-3 py-2.5 text-[15px] font-semibold transition',
                type === 'banner' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600',
              )}
            >
              Баннер
            </button>
          </div>
        </div>

        {type === 'banner' && (
          <div>
            <span className="label">Место баннера</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['top', 'Над лентой'],
                  ['feed', 'В ленте объявлений'],
                  ['bottom', 'Под лентой'],
                  ['side', 'В левой колонке'],
                ] as [BannerSlot, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSlot(value)}
                  className={cn(
                    'rounded-xl border px-3 py-2.5 text-[14px] font-semibold transition',
                    slot === value
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-slate-200 text-slate-600',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <span className="label mt-3">Чем показывать</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('image')}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-[14px] font-semibold transition',
                  mode === 'image' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600',
                )}
              >
                Картинка
              </button>
              <button
                type="button"
                onClick={() => setMode('html')}
                className={cn(
                  'rounded-xl border px-3 py-2.5 text-[14px] font-semibold transition',
                  mode === 'html' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600',
                )}
              >
                HTML-код
              </button>
            </div>
          </div>
        )}

        {type === 'banner' && mode === 'html' && (
          <label className="block">
            <span className="label">HTML-код баннера</span>
            <textarea
              value={htmlCode}
              onChange={(event) => setHtmlCode(event.target.value)}
              rows={8}
              spellCheck={false}
              className="field resize-y font-mono text-[12.5px]"
              placeholder={'<a href="https://…"><img src="https://…" alt=""></a>'}
            />
            <span className="mt-1 block text-[12.5px] leading-relaxed text-slate-500">
              Подходит код любой рекламной сети. Вставляйте его целиком, как выдаёт сеть: скрипт-загрузчик
              подключим в &lt;head&gt; сайта, а блок баннера покажем на месте.
            </span>
          </label>
        )}

        {!(type === 'banner' && mode === 'html') && (
        <div>
          <span className="label">Картинка</span>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400"
          >
            {image ? (
              <img src={image} alt="" className="h-full w-full object-cover" />
            ) : uploading ? (
              <Loader2 size={22} className="animate-spin" />
            ) : (
              <span className="flex flex-col items-center gap-1.5">
                <ImagePlus size={22} />
                <span className="text-[13.5px] font-medium">Загрузить изображение</span>
              </span>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => void upload(event.target.files?.[0])}
          />
          <input
            value={imageLink}
            onChange={(event) => {
              const value = event.target.value
              setImageLink(value)
              setImage(value.trim() || null)
            }}
            className="field mt-2"
            placeholder="…или вставьте ссылку на картинку"
          />
        </div>
        )}

        <label className="block">
          <span className="label">{type === 'banner' ? 'Название (для себя)' : 'Заголовок'}</span>
          <input value={title} onChange={(event) => setTitle(event.target.value.slice(0, 120))} className="field" placeholder="Например, скидка 30% в кофейне" />
        </label>

        {type !== 'banner' && (
          <label className="block">
            <span className="label">Текст</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value.slice(0, 500))}
              rows={3}
              className="field resize-none"
              placeholder="Короткое описание предложения"
            />
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="block">
            <span className="label">Город</span>
            <Select
              value={city}
              onChange={setCity}
              groups={[
                { label: 'Все города', options: [{ value: ALL_CITIES, label: ALL_CITIES }] },
                ...REGIONS.map((region) => ({
                  label: region.label,
                  options: region.cities.map((item) => ({ value: item, label: item })),
                })),
              ]}
            />
          </div>
          <label className="block">
            <span className="label">Срок, дней</span>
            <input
              value={days}
              onChange={(event) => setDays(event.target.value.replace(/[^\d]/g, ''))}
              inputMode="numeric"
              className="field"
              placeholder="14"
            />
          </label>
        </div>

        {type === 'feed' && (
          <div className="block">
            <span className="label">Показывать во вкладке</span>
            <Select
              value={targetTab}
              onChange={(value) => setTargetTab(value as TabKey | 'all')}
              options={[
                { value: 'all', label: 'Все вкладки' },
                { value: 'home', label: 'Квартиры' },
                { value: 'masters', label: 'Мастера' },
                { value: 'services', label: 'Услуги' },
                { value: 'deals', label: 'Акции' },
              ]}
            />
          </div>
        )}

        <label className="block">
          <span className="label">Ссылка перехода</span>
          <input value={link} onChange={(event) => setLink(event.target.value)} className="field" placeholder="https://…" />
        </label>

        <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-amber-700">
          Сторис показываются в ленте сторис, карточки - каждые 5 объявлений. Баннер «над лентой» занимает всю ширину
          списка, «в левой колонке» - узкий блок под карточкой «Есть что предложить городу?». Клики считаются автоматически.
        </p>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Content moderation
// ---------------------------------------------------------------------------
