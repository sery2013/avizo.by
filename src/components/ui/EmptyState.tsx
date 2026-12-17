import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  secondary?: ReactNode
}

export function EmptyState({ icon, title, description, actionLabel, onAction, secondary }: EmptyStateProps) {
  return (
    <div className="animate-pop-in px-6 py-14 text-center">
      <div className="relative mx-auto mb-5 grid h-20 w-20 place-items-center">
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-brand-100 to-brand-50" />
        <div className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-amber-200/80 blur-[1px]" />
        <div className="absolute -bottom-1 -left-2 h-4 w-4 rounded-full bg-emerald-200/80 blur-[1px]" />
        <div className="relative text-brand-600">{icon ?? <span className="text-3xl">🔍</span>}</div>
      </div>
      <h3 className="text-[19px] font-bold tracking-tight text-slate-900">{title}</h3>
      {description && <p className="mx-auto mt-1.5 max-w-[280px] text-[15.5px] leading-relaxed text-slate-500">{description}</p>}
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="btn-primary mx-auto mt-5 px-5">
          <Plus size={17} />
          {actionLabel}
        </button>
      )}
      {secondary && <div className="mt-3">{secondary}</div>}
    </div>
  )
}
