import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'

interface SheetProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  title?: string
  subtitle?: string
  full?: boolean
  footer?: ReactNode
  hideHandle?: boolean
}

export function Sheet({ open, onClose, children, title, subtitle, full, footer, hideHandle }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          'relative flex w-full max-w-[480px] animate-sheet-up flex-col rounded-t-3xl bg-white shadow-sheet md:max-w-[600px] md:animate-pop-in md:rounded-3xl',
          full ? 'h-[94vh] md:h-[88vh]' : 'max-h-[90vh]',
        )}
      >
        {!hideHandle && <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-slate-200 md:hidden" />}
        {(title || subtitle) && (
          <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-3 pt-3">
            <div>
              {title && <h2 className="text-[17px] font-bold tracking-tight text-slate-900">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-[12.5px] text-slate-500">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200"
            >
              <X size={18} />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && <div className="shrink-0 border-t border-slate-100 bg-white p-4 pb-safe">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
