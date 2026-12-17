import { useState } from 'react'
import { Check, Copy, Send } from 'lucide-react'
import { useToast } from '../hooks/useToast'

const VIBER = (text: string) => `viber://forward?text=${encodeURIComponent(text)}`
const TELEGRAM = (text: string, url: string) =>
  `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
const WHATSAPP = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`

export function ShareRow({ title, url: urlProp }: { title: string; url?: string }) {
  const { show } = useToast()
  const [copied, setCopied] = useState(false)
  const url = urlProp || (typeof window === 'undefined' ? '' : window.location.href.split('?')[0])
  const text = `${title} - Avizo BY`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      setCopied(true)
      show('Ссылка скопирована', 'success')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      show('Не удалось скопировать ссылку', 'error')
    }
  }

  return (
    <section className="mt-5">
      <h2 className="text-[17px] font-bold text-slate-900">Поделиться</h2>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <a
          href={TELEGRAM(text, url)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-[15px] font-semibold text-sky-700 ring-1 ring-sky-100 transition active:scale-[.98]"
        >
          <Send size={15} />
          Telegram
        </a>
        <a
          href={VIBER(`${text} ${url}`)}
          className="flex items-center justify-center gap-2 rounded-xl bg-violet-50 px-3 py-2.5 text-[15px] font-semibold text-violet-700 ring-1 ring-violet-100 transition active:scale-[.98]"
        >
          Viber
        </a>
        <a
          href={WHATSAPP(`${text} ${url}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-[15px] font-semibold text-emerald-700 ring-1 ring-emerald-100 transition active:scale-[.98]"
        >
          WhatsApp
        </a>
        <button
          type="button"
          onClick={() => void copy()}
          className="flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-[15px] font-semibold text-slate-700 ring-1 ring-slate-200 transition active:scale-[.98]"
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? 'Скопировано' : 'Ссылка'}
        </button>
      </div>
    </section>
  )
}
