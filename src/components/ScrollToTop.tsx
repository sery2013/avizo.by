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
        'fixed right-4 z-40 grid h-11 w-11 place-items-center rounded-full bg-white text-slate-600 shadow-lg ring-1 ring-slate-200 transition duration-200 hover:text-brand-600 lg:bottom-6 lg:right-6',
        'bottom-[calc(4.75rem+env(safe-area-inset-bottom))]',
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0',
      )}
    >
      <ArrowUp size={18} strokeWidth={2.4} />
    </button>
  )
}
