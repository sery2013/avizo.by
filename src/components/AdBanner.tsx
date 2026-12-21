import { useEffect, useRef, useState } from 'react'
import { bannerHtmlOf, fetchBanner, registerAdClick } from '../lib/queries'
import type { Ad, BannerSlot } from '../lib/types'
import { cn } from '../lib/utils'
import { useCity } from '../hooks/useCity'

const YANDEX_MARKERS = /yaContextCb|yandex_rtb|Ya\.Context/

/** Рекламные сети вроде Яндекса ждут window.yaContextCb до загрузки своего скрипта. */
function ensureAdNetworkLoaders(html: string) {
  if (!YANDEX_MARKERS.test(html)) return
  const scope = window as unknown as { yaContextCb?: unknown[] }
  scope.yaContextCb = scope.yaContextCb ?? []
  if (document.querySelector('script[data-ad-context]')) return
  const script = document.createElement('script')
  script.src = 'https://yandex.ru/ads/system/context.js'
  script.async = true
  script.dataset.adContext = '1'
  document.head.appendChild(script)
}

/** Одинаковые блоки в двух местах конфликтуют по id, поэтому дописываем свой суффикс. */
function scopedBannerHtml(html: string, key: string) {
  return html.replace(/yandex_rtb_[A-Za-z0-9_-]+/g, (match) => `${match}_${key}`)
}

/** Сеть может рисовать баннер в iframe, картинкой или своим тегом — считаем любой непустой элемент. */
function hasAdContent(host: HTMLElement): boolean {
  return Array.from(host.querySelectorAll('*')).some(
    (element) =>
      element.tagName !== 'SCRIPT' &&
      (element.tagName === 'IFRAME' || (element as HTMLElement).offsetHeight > 0),
  )
}

function mountAdHtml(host: HTMLElement, html: string): boolean {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  // Код, который начинается со <script>, парсер кладёт в head — такие узлы тоже нужны.
  const headNodes = Array.from(parsed.head.childNodes).filter(
    (node) => !['META', 'TITLE', 'BASE'].includes(node.nodeName),
  )
  const nodes = [...headNodes, ...Array.from(parsed.body.childNodes)]

  host.replaceChildren()
  nodes.forEach((node) => host.appendChild(document.importNode(node, true)))

  // innerHTML не запускает <script>. Пересоздаём скрипт на том же месте: многие сети
  // рисуют баннер рядом со своим тегом, и в <head> он оказался бы невидимым.
  host.querySelectorAll('script').forEach((original) => {
    const script = document.createElement('script')
    Array.from(original.attributes).forEach((attribute) => script.setAttribute(attribute.name, attribute.value))
    script.text = original.textContent ?? ''
    original.replaceWith(script)
  })

  return Array.from(host.childNodes).some(
    (node) => node.nodeType === Node.ELEMENT_NODE || (node.textContent ?? '').trim().length > 0,
  )
}

/** Рекламный баннер: «top» — над лентой, «side» — в левой колонке, «feed» — между объявлениями, «bottom» — под лентой. */
export function AdBanner({ slot }: { slot: BannerSlot }) {
  const { city } = useCity()
  const [ad, setAd] = useState<Ad | null>(null)
  const [hasMarkup, setHasMarkup] = useState(true)
  const [status, setStatus] = useState<'waiting' | 'filled' | 'empty'>('waiting')
  const htmlRef = useRef<HTMLDivElement>(null)
  const html = ad ? bannerHtmlOf(ad) : null

  useEffect(() => {
    let active = true
    void fetchBanner(slot, city)
      .then((found) => {
        if (active) setAd(found)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [slot, city])

  useEffect(() => {
    const host = htmlRef.current
    if (!host || !html) return
    ensureAdNetworkLoaders(html)
    setStatus('waiting')
    setHasMarkup(mountAdHtml(host, scopedBannerHtml(html, `${slot}-${ad?.id.slice(0, 8) ?? ''}`)))
    // Сеть рисует баннер не сразу. Ждём её ответ и убираем пустое место, если показа не будет.
    let tries = 0
    const timer = window.setInterval(() => {
      tries += 1
      if (hasAdContent(host)) {
        setStatus('filled')
        window.clearInterval(timer)
        return
      }
      if (tries >= 20) {
        setStatus('empty')
        window.clearInterval(timer)
      }
    }, 500)
    return () => window.clearInterval(timer)
  }, [html, slot, ad?.id])

  if (!ad) return null
  if (!html && !ad.image_url) return null

  const label = (
    <span className="pointer-events-none absolute right-2 top-2 z-10 rounded-full bg-black/45 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-white/90">
      Реклама
    </span>
  )

  const minHeight = slot === 'top' ? 100 : slot === 'feed' ? 120 : slot === 'bottom' ? 150 : 250

  if (html) {
    return (
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl ring-1 ring-slate-900/5',
          slot !== 'feed' && 'mt-3',
          (!hasMarkup || status === 'empty') && 'hidden',
          // Прозрачная, но измеряемая рамка: сети пропускают скрытые блоки и не дают рекламу.
          status === 'waiting' && 'pointer-events-none opacity-0',
        )}
      >
        {/* Сети нужен блок с размером, иначе они пропускают показ. */}
        <div ref={htmlRef} className="ad-html-banner" style={{ minHeight }} />
        {label}
      </div>
    )
  }

  const picture = (
    <img
      src={ad.image_url ?? ''}
      alt={ad.title}
      loading="lazy"
      className={cn('w-full object-cover', slot === 'top' ? 'max-h-[150px]' : 'max-h-[260px]')}
    />
  )

  return (
    <div className={cn('relative overflow-hidden rounded-2xl ring-1 ring-slate-900/5', slot !== 'feed' && 'mt-3')}>
      {ad.link_url ? (
        <a
          href={ad.link_url}
          target="_blank"
          rel="noreferrer noopener sponsored"
          onClick={() => void registerAdClick(ad.id)}
          className="block"
        >
          {picture}
        </a>
      ) : (
        picture
      )}
      {label}
    </div>
  )
}
