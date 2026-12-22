import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { cn } from '../lib/utils'

type Tone = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  message: string
  tone: Tone
}

interface ToastContextValue {
  show: (message: string, tone?: Tone) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)

  const show = useCallback((message: string, tone: Tone = 'info') => {
    counter.current += 1
    const id = counter.current
    setItems((prev) => [...prev.slice(-2), { id, message, tone }])
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id))
    }, 3600)
  }, [])

  const value = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[120] mx-auto flex w-full max-w-[480px] flex-col items-center gap-2 px-4">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'animate-pop-in flex w-full items-start gap-2.5 rounded-xl px-3.5 py-3 text-[15px] font-medium shadow-lg ring-1',
              item.tone === 'success' && 'bg-emerald-600 text-white ring-emerald-700/20',
              item.tone === 'error' && 'bg-rose-600 text-white ring-rose-700/20',
              item.tone === 'info' &&
                'bg-white text-slate-900 ring-slate-900/10 dark:bg-slate-800 dark:text-white dark:ring-white/10',
            )}
          >
            {item.tone === 'success' && <CheckCircle2 size={17} className="mt-px shrink-0" />}
            {item.tone === 'error' && <XCircle size={17} className="mt-px shrink-0" />}
            {item.tone === 'info' && <Info size={17} className="mt-px shrink-0" />}
            <span className="leading-snug">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
