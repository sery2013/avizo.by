import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { cn } from '../lib/utils'

export function BackButton({ to = '/', className }: { to?: string; className?: string }) {
  const navigate = useNavigate()

  const goBack = () => {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1)
      return
    }
    navigate(to)
  }

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label="Назад"
      className={cn(
        'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5 transition hover:text-slate-900 active:scale-[.97]',
        className,
      )}
    >
      <ArrowLeft size={18} />
    </button>
  )
}
