import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { clearSiteSettingsCache } from '../../hooks/useSiteSettings'
import { DEFAULT_PRIVACY_POLICY, DEFAULT_TERMS } from '../../lib/legal'
import { errorMessage, fetchSiteSettings, saveSiteSettings } from '../../lib/queries'

const DOCS = [
  { key: 'privacy', label: 'Политика конфиденциальности', path: '/privacy', sample: DEFAULT_PRIVACY_POLICY },
  { key: 'terms', label: 'Пользовательское соглашение', path: '/terms', sample: DEFAULT_TERMS },
] as const

export function DocsAdmin() {
  const { show } = useToast()
  const [privacy, setPrivacy] = useState('')
  const [terms, setTerms] = useState('')
  const [initial, setInitial] = useState({ privacy: '', terms: '' })
  const [updated, setUpdated] = useState({ privacy: '', terms: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchSiteSettings()
      .then((data) => {
        if (!active || !data) return
        const values = {
          privacy: data.privacy_body ?? '',
          terms: data.terms_body ?? '',
        }
        setPrivacy(values.privacy)
        setTerms(values.terms)
        setInitial(values)
        setUpdated({
          privacy: data.privacy_updated_at ?? '',
          terms: data.terms_updated_at ?? '',
        })
      })
      .catch((error) => show(errorMessage(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [show])

  const save = async () => {
    setSaving(true)
    try {
      const now = new Date().toISOString()
      const patch: Record<string, string | null> = {
        privacy_body: privacy.trim(),
        terms_body: terms.trim(),
      }
      if (privacy.trim() !== initial.privacy.trim()) patch.privacy_updated_at = now
      if (terms.trim() !== initial.terms.trim()) patch.terms_updated_at = now
      await saveSiteSettings(patch)
      clearSiteSettingsCache()
      setInitial({ privacy: privacy.trim(), terms: terms.trim() })
      show('Документы сохранены', 'success')
    } catch (error) {
      show(errorMessage(error), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="skeleton h-64 rounded-2xl" />

  return (
    <div className="space-y-3">
      {DOCS.map((doc) => {
        const value = doc.key === 'privacy' ? privacy : terms
        const setValue = doc.key === 'privacy' ? setPrivacy : setTerms
        return (
          <div key={doc.key} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[16px] font-bold text-slate-900">{doc.label}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-slate-500">
                  Отдельная страница, ссылка - внизу каждой страницы сайта. Строка с «## » становится
                  заголовком, с «- » - пунктом списка, пустая строка - новый абзац.
                </p>
              </div>
              <Link
                to={doc.path}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[13.5px] font-semibold text-slate-600 transition hover:bg-slate-200"
              >
                Открыть
              </Link>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setValue(doc.sample)}
                className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[13.5px] font-semibold text-slate-600 transition hover:bg-slate-200"
              >
                Вставить готовый текст
              </button>
              <span className="text-[13.5px] text-slate-400">
                {value.trim()
                  ? `Своя редакция · ${value.trim().length} символов`
                  : 'Пусто - показывается готовый текст по умолчанию'}
              </span>
            </div>

            <textarea
              value={value}
              onChange={(event) => setValue(event.target.value)}
              rows={14}
              placeholder="Оставьте пустым, чтобы показывать готовый текст. Или вставьте свою редакцию."
              className="field mt-2 resize-y font-mono text-[14px] leading-relaxed"
            />
            {updated[doc.key] ? (
              <p className="mt-1.5 text-[13px] text-slate-400">
                Редакция от{' '}
                {new Date(updated[doc.key]).toLocaleDateString('ru-RU', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
                . Дата обновится при сохранении изменённого текста.
              </p>
            ) : null}
          </div>
        )
      })}

      <button type="button" onClick={save} disabled={saving} className="btn-primary w-full">
        {saving && <Loader2 size={15} className="animate-spin" />}
        Сохранить документы
      </button>
    </div>
  )
}
