import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

export function PageHeader({ title, subtitle, backTo = '/profile' }: { title: string; subtitle?: string; backTo?: string }) {
  const navigate = useNavigate()
  return (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        onClick={() => navigate(backTo)}
        aria-label="Назад"
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-600 shadow-sm ring-1 ring-slate-900/5"
      >
        <ArrowLeft size={18} />
      </button>
      <div>
        <h1 className="text-[18px] font-extrabold leading-tight tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="text-[11.5px] text-slate-500">{subtitle}</p>}
      </div>
    </div>
  )
}
