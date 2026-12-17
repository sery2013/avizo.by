import { useMemo } from 'react'
import { Mail, ShieldCheck } from 'lucide-react'
import { BackButton } from '../components/BackButton'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { DEFAULT_PRIVACY_POLICY, DEFAULT_TERMS } from '../lib/legal'
import { useSeo, useSiteMeta } from '../lib/seo'

type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] }

function parse(text: string): Block[] {
  const blocks: Block[] = []
  let list: string[] | null = null
  let paragraph: string[] = []

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ kind: 'paragraph', text: paragraph.join(' ') })
      paragraph = []
    }
  }
  const flushList = () => {
    if (list) {
      blocks.push({ kind: 'list', items: list })
      list = null
    }
  }

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      flushParagraph()
      flushList()
      continue
    }
    if (line.startsWith('## ')) {
      flushParagraph()
      flushList()
      blocks.push({ kind: 'heading', text: line.slice(3).trim() })
      continue
    }
    if (line.startsWith('- ') || line.startsWith('- ')) {
      flushParagraph()
      list ??= []
      list.push(line.slice(2).trim())
      continue
    }
    flushList()
    paragraph.push(line)
  }
  flushParagraph()
  flushList()
  return blocks
}

function formatDate(value: string | null | undefined) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function PrivacyPage() {
  return <LegalDocument kind="privacy" />
}

export function TermsPage() {
  return <LegalDocument kind="terms" />
}

function LegalDocument({ kind }: { kind: 'privacy' | 'terms' }) {
  const isTerms = kind === 'terms'
  const { settings, loading } = useSiteSettings()
  const site = useSiteMeta()
  const text = isTerms
    ? settings?.terms_body?.trim() || DEFAULT_TERMS
    : settings?.privacy_body?.trim() || DEFAULT_PRIVACY_POLICY
  const blocks = useMemo(() => parse(text), [text])
  const updated = formatDate(isTerms ? settings?.terms_updated_at : settings?.privacy_updated_at)
  const email = settings?.email?.trim()

  useSeo({
    title: `${isTerms ? 'Пользовательское соглашение' : 'Политика конфиденциальности'} | ${site.name}`,
    description: isTerms
      ? `Условия использования ${site.name}: правила размещения объявлений, ответственность сторон, модерация и порядок обращений.`
      : `Какие данные собирает ${site.name}, зачем они нужны, кому передаются, сколько хранятся и как отозвать согласие на обработку.`,
    path: isTerms ? '/terms' : '/privacy',
  })

  return (
    <div className="mx-auto w-full max-w-[820px] px-4 pb-10 pt-3">
      <div className="flex items-center gap-3">
        <BackButton to="/" />
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-slate-400">Документы</p>
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-slate-900">
            {isTerms ? 'Пользовательское соглашение' : 'Политика конфиденциальности'}
          </h1>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[13.5px] text-slate-500">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 font-semibold text-brand-700">
          <ShieldCheck size={13} /> {isTerms ? 'Публичная оферта' : 'Закон РБ № 99-З'}
        </span>
        {updated ? <span className="rounded-full bg-slate-100 px-2.5 py-1">Редакция от {updated}</span> : null}
      </div>

      {loading && !settings ? (
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-16 rounded-2xl" />
          ))}
        </div>
      ) : (
        <article className="card mt-4 px-4 py-5 sm:px-6">
          {blocks.map((block, index) => {
            if (block.kind === 'heading') {
              return (
                <h2
                  key={index}
                  className="mt-6 text-[17px] font-bold leading-snug text-slate-900 first:mt-0"
                >
                  {block.text}
                </h2>
              )
            }
            if (block.kind === 'list') {
              return (
                <ul key={index} className="mt-2 space-y-1.5">
                  {block.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="flex gap-2 text-[15.5px] leading-relaxed text-slate-600">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )
            }
            return (
              <p key={index} className="mt-2.5 text-[15.5px] leading-relaxed text-slate-600">
                {block.text}
              </p>
            )
          })}

          <div className="mt-6 rounded-2xl bg-slate-50 p-3.5">
            <p className="text-[14.5px] font-semibold text-slate-800">Вопросы по данным</p>
            {email ? (
              <a
                href={`mailto:${email}`}
                className="mt-1 inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand-600 hover:underline"
              >
                <Mail size={14} /> {email}
              </a>
            ) : (
              <p className="mt-1 text-[14.5px] text-slate-500">
                Адрес для обращений указан в контактах внизу сайта.
              </p>
            )}
          </div>
        </article>
      )}
    </div>
  )
}
