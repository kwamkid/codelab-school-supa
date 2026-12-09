'use client'

// Multi-select chips (dates, options): tap to toggle. Selected = solid brand colour.

import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ToggleChipOption { value: string; label: string; hint?: string; disabled?: boolean }

export function ToggleChips({ options, values, onChange, disabled, className }: {
  options: ToggleChipOption[]; values: string[]; onChange: (v: string[]) => void; disabled?: boolean; className?: string
}) {
  const toggle = (v: string) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {options.map((o) => {
        const on = values.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            disabled={disabled || o.disabled}
            onClick={() => toggle(o.value)}
            className={cn(
              'press-flat inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-base transition-colors disabled:opacity-50',
              on ? 'border-primary bg-primary text-white' : 'border-gray-200 bg-white text-gray-700',
            )}
          >
            {on && <Check className="h-4 w-4" />}
            {o.label}
            {o.hint && <span className={cn('text-sm', on ? 'text-white/80' : 'text-gray-500')}>{o.hint}</span>}
          </button>
        )
      })}
    </div>
  )
}
