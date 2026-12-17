import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type SelectOption = { value: string; label: string }

type Props = {
  value: string
  onChange: (value: string) => void
  options?: SelectOption[]
  groups?: { label: string; options: SelectOption[] }[]
  placeholder?: string
  disabled?: boolean
  className?: string
  ariaLabel?: string
}

type Row = { type: 'group'; label: string } | { type: 'option'; option: SelectOption; index: number }

/** Список вместо нативного select: попап красится в цвета темы, а не в системный синий. */
export function Select({
  value,
  onChange,
  options = [],
  groups = [],
  placeholder = 'Выберите',
  disabled = false,
  className = 'field',
  ariaLabel,
}: Props) {
  const [open, setOpen] = useState(false)
  const [dropUp, setDropUp] = useState(false)
  const [active, setActive] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const rows: Row[] = []
  let flat: SelectOption[] = []
  if (groups.length) {
    for (const group of groups) {
      rows.push({ type: 'group', label: group.label })
      for (const option of group.options) {
        rows.push({ type: 'option', option, index: flat.length })
        flat.push(option)
      }
    }
  } else {
    for (const option of options) {
      rows.push({ type: 'option', option, index: flat.length })
      flat.push(option)
    }
  }

  const current = flat.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onEscape)
    }
  }, [open])

  useEffect(() => {
    if (!open || active < 0) return
    menuRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const openMenu = () => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (rect) setDropUp(rect.bottom + 320 > window.innerHeight && rect.top > 320)
    setActive(Math.max(0, flat.findIndex((option) => option.value === value)))
    setOpen(true)
  }

  const choose = (next: string) => {
    onChange(next)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        openMenu()
      }
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => Math.min(flat.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(0, index - 1))
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (flat[active]) choose(flat[active].value)
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`${className} flex items-center justify-between gap-2 text-left disabled:opacity-60`}
      >
        <span className={`truncate ${current ? '' : 'text-slate-400'}`}>{current ? current.label : placeholder}</span>
        <ChevronDown size={16} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="listbox"
          className={`sel-menu absolute z-50 max-h-72 w-full overflow-auto rounded-xl bg-white p-1 shadow-lg ring-1 ring-slate-900/10 ${
            dropUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {rows.map((row) =>
            row.type === 'group' ? (
              <p
                key={`group-${row.label}`}
                className="px-3 pb-1 pt-2 text-[12px] font-bold uppercase tracking-wide text-slate-400"
              >
                {row.label}
              </p>
            ) : (
              <button
                key={`${row.option.value}-${row.index}`}
                type="button"
                role="option"
                aria-selected={row.option.value === value}
                data-index={row.index}
                onMouseEnter={() => setActive(row.index)}
                onClick={() => choose(row.option.value)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[15px] ${
                  row.option.value === value
                    ? 'bg-brand-50 font-semibold text-brand-700'
                    : row.index === active
                      ? 'bg-slate-50 text-slate-900'
                      : 'text-slate-700'
                }`}
              >
                <span className="truncate">{row.option.label}</span>
                {row.option.value === value && <Check size={15} className="shrink-0" />}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  )
}
