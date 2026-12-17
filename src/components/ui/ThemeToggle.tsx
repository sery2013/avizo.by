import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemeMode } from '../../lib/theme'
import { cn } from '../../lib/utils'

const OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: 'Светлая', icon: Sun },
  { mode: 'dark', label: 'Тёмная', icon: Moon },
  { mode: 'system', label: 'Как в телефоне', icon: Monitor },
]

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { mode, setMode } = useTheme()

  if (compact) {
    const next = mode === 'dark' ? 'light' : 'dark'
    const Icon = mode === 'dark' ? Sun : Moon
    return (
      <button
        type="button"
        onClick={() => setMode(next)}
        aria-label={mode === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
        title={mode === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
        className="grid h-9 w-9 place-items-center rounded-full text-slate-500 ring-1 ring-slate-200 transition hover:bg-slate-50 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800"
      >
        <Icon size={16} />
      </button>
    )
  }

  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
      {OPTIONS.map((option) => {
        const active = mode === option.mode
        return (
          <button
            key={option.mode}
            type="button"
            onClick={() => setMode(option.mode)}
            aria-pressed={active}
            className={cn(
              'flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[13px] font-semibold transition',
              active
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-700',
            )}
          >
            <option.icon size={15} />
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
