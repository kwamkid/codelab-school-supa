'use client'

// Multi-select chips (dates, options): tap to toggle. Selected = solid brand colour.

import { Check } from 'lucide-react'
import { Chip } from '@/components/ui/chip'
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
          <Chip key={o.value} on={on} disabled={disabled || o.disabled} onClick={() => toggle(o.value)}>
            {on && <Check className="h-4 w-4" />}
            {o.label}
            {o.hint && <span className="chip-note">{o.hint}</span>}
          </Chip>
        )
      })}
    </div>
  )
}
