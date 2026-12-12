import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, X } from 'lucide-react'
import type { Ad } from '../lib/types'
import { cn, safeExternalUrl, timeAgo } from '../lib/utils'
import { registerAdClick } from '../lib/queries'
import { StoriesSkeleton } from './ui/Skeleton'

const STORY_DURATION = 5000

export function Stories({ stories, loading }: { stories: Ad[]; loading: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  if (loading) return <StoriesSkeleton />
  if (!stories.length) return null

  return (
    <div className="no-scrollbar flex gap-3.5 overflow-x-auto px-4 pb-1 pt-1.5">
      {stories.map((story, index) => (
        <button
          key={story.id}
          type="button"
          onClick={() => setOpenIndex(index)}
          className="group flex w-[70px] shrink-0 flex-col items-center gap-1.5"
        >
          <span className="relative rounded-full bg-gradient-to-tr from-amber-400 via-rose-400 to-brand-500 p-[2.5px] shadow-sm">
            <span className="block rounded-full bg-slate-50 p-[2px]">
              {story.image_url ? (
                <img
                  src={story.image_url}
                  alt={story.title}
                  loading="lazy"
                  className="h-[58px] w-[58px] rounded-full object-cover transition group-active:scale-95"
                />
              ) : (
                <span className="grid h-[58px] w-[58px] place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-600 text-lg font-bold text-white">
                  {story.title.slice(0, 1).toUpperCase()}
                </span>
              )}
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-slate-50 bg-emerald-500" />
          </span>
          <span className="line-clamp-2 w-full text-center text-[10.5px] font-medium leading-tight text-slate-600">
            {story.title}
          </span>
        </button>
      ))}

      {openIndex !== null && (
        <StoryViewer stories={stories} startIndex={openIndex} onClose={() => setOpenIndex(null)} />
      )}
    </div>
  )
}

function StoryViewer({ stories, startIndex, onClose }: { stories: Ad[]; startIndex: number; onClose: () => void }) {
  const [index, setIndex] = useState(startIndex)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const elapsed = useRef(0)
  const startedAt = useRef(Date.now())
  const story = stories[index]

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  useEffect(() => {
    elapsed.current = 0
    setProgress(0)
    startedAt.current = Date.now()
  }, [index])

  useEffect(() => {
    if (paused) return
    startedAt.current = Date.now()
    const timer = window.setInterval(() => {
      const value = Math.min(100, ((elapsed.current + Date.now() - startedAt.current) / STORY_DURATION) * 100)
      setProgress(value)
      if (value >= 100) {
        window.clearInterval(timer)
        elapsed.current = 0
        if (index < stories.length - 1) setIndex(index + 1)
        else onClose()
      }
    }, 50)
    return () => {
      window.clearInterval(timer)
      elapsed.current += Date.now() - startedAt.current
    }
  }, [index, paused, stories.length, onClose])

  if (!story) return null

  const goPrev = () => {
    if (index > 0) setIndex(index - 1)
    else {
      elapsed.current = 0
      setProgress(0)
      startedAt.current = Date.now()
    }
  }

  const goNext = () => {
    if (index < stories.length - 1) setIndex(index + 1)
    else onClose()
  }

  const link = safeExternalUrl(story.link_url)

  const handleOpenLink = async () => {
    await registerAdClick(story.id)
    if (link) window.open(link, '_blank', 'noopener,noreferrer')
  }

  return createPortal(
    <div className="fixed inset-0 z-[130] bg-slate-950">
      <div className="relative mx-auto flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-slate-900">
        {story.image_url ? (
          <img src={story.image_url} alt={story.title} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-brand-600 via-brand-500 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/10 to-slate-950/85" />

        <div className="relative z-10 px-3 pt-3">
          <div className="flex gap-1">
            {stories.map((item, itemIndex) => (
              <div key={item.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-100 ease-linear"
                  style={{
                    width: itemIndex < index ? '100%' : itemIndex === index ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white/15 ring-1 ring-white/30">
                {story.image_url ? (
                  <img src={story.image_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-sm font-bold text-white">{story.title.slice(0, 1)}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-white">{story.title}</p>
                <p className="text-[11px] text-white/70">
                  Реклама · {story.city} · {timeAgo(story.created_at)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="relative z-10 flex flex-1 items-stretch">
          <button type="button" aria-label="Предыдущая история" onClick={goPrev} className="w-1/3" />
          <button
            type="button"
            aria-label="Следующая история"
            onClick={goNext}
            className="w-2/3"
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            onPointerLeave={() => setPaused(false)}
          />
        </div>

        <div className="relative z-10 space-y-3 bg-gradient-to-t from-slate-950/80 to-transparent p-5 pb-8">
          {story.description && (
            <p className="text-[14px] leading-relaxed text-white/90 drop-shadow">{story.description}</p>
          )}
          {link && (
            <button
              type="button"
              onClick={handleOpenLink}
              className={cn(
                'flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-[14px] font-semibold text-slate-900',
                'shadow-lg transition active:scale-[.99]',
              )}
            >
              Перейти
              <ExternalLink size={16} />
            </button>
          )}
        </div>

      </div>
    </div>,
    document.body,
  )
}
