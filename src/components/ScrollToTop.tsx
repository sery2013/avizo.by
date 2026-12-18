import { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { cn } from '../lib/utils'

const SHOW_AFTER = 700

export function ScrollToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > SHOW_AFTER)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <button
      type="button"
      aria-label="Наверх"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={cn(
        // Показываем только там, где кнопка помещается в поле за рамкой сайта (1200 px), иначе она наезжает на карточки.
        // На узких экранах кнопка мельче и жмётся к краю, чтобы не наезжать на карточки в рамке 1200 px.
        'fixed bottom-6 right-2 z-40 hidden h-9 w-9 place-items-center rounded-full bg-white text-slate-600 shadow-lg ring-1 ring-slate-200 transition duration-200 hover:text-brand-600 lg:grid min-[1340px]:right-4 min-[1340px]:h-11 min-[1340px]:w-11',
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0',
      )}
    >
      <ArrowUp size={18} strokeWidth={2.4} />
    </button>
  )
}
