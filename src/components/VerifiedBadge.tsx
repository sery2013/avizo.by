import { ShieldCheck } from 'lucide-react'

export function VerifiedBadge({ size = 'sm', className = '' }: { size?: 'sm' | 'md'; className?: string }) {
  const box = size === 'md' ? 'gap-1 px-2 py-0.5 text-[12.5px]' : 'gap-[3px] px-1.5 py-[1px] text-[11.5px]'
  const icon = size === 'md' ? 13 : 11
  return (
    <span
      title="Номер телефона подтверждён"
      className={`inline-flex shrink-0 items-center rounded-full bg-emerald-50 font-bold text-emerald-700 ring-1 ring-emerald-200 ${box} ${className}`}
    >
      <ShieldCheck size={icon} strokeWidth={2.4} />
      Проверен
    </span>
  )
}
