'use client'

// components/ui/segmented-control.tsx — one-of-N choice as joined buttons
// (attendance มา/สาย/ขาด/ลา/ป่วย …). Each option has a tone: idle = pastel,
// selected = solid. Desktop: h-11 icon + label. Phone (`fullOnPhone`): the
// row stretches to full width, equal columns, label only (icon from sm up) so
// 5 options still fit a 375px screen.
//
// <SegmentedControl value={s} onChange={setS} options={[{ value: 'present', label: 'มา', icon: CheckCircle, tone: 'green' }]} />

import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type SegmentTone = 'green' | 'orange' | 'red' | 'blue' | 'yellow' | 'gray'

const IDLE: Record<SegmentTone, string> = {
  green: 'text-green-700 hover:bg-green-50',
  orange: 'text-orange-700 hover:bg-orange-50',
  red: 'text-red-700 hover:bg-red-50',
  blue: 'text-blue-700 hover:bg-blue-50',
  yellow: 'text-yellow-700 hover:bg-yellow-50',
  gray: 'text-gray-700 hover:bg-gray-50',
}

const ACTIVE: Record<SegmentTone, string> = {
  green: 'bg-green-600 text-white hover:bg-green-700',
  orange: 'bg-orange-500 text-white hover:bg-orange-600',
  red: 'bg-red-600 text-white hover:bg-red-700',
  blue: 'bg-blue-600 text-white hover:bg-blue-700',
  yellow: 'bg-yellow-500 text-white hover:bg-yellow-600',
  gray: 'bg-gray-700 text-white hover:bg-gray-800',
}

// equal phone columns (static class names so Tailwind keeps them)
const GRID_COLS: Record<number, string> = {
  2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-6',
}

export interface SegmentOption<V extends string> {
  value: V
  label: string
  icon?: LucideIcon
  tone?: SegmentTone
}

export function SegmentedControl<V extends string>({
  value, onChange, options, fullOnPhone = true, ariaLabel, className,
}: {
  value: V | '' | null | undefined
  onChange: (value: V) => void
  options: SegmentOption<V>[]
  /** phone: stretch to full width, equal columns, hide icons */
  fullOnPhone?: boolean
  ariaLabel?: string
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'divide-x overflow-hidden rounded-lg border bg-background',
        fullOnPhone ? cn('grid w-full sm:inline-flex sm:w-auto', GRID_COLS[options.length] ?? 'grid-cols-5') : 'inline-flex',
        className,
      )}
    >
      {options.map((o) => {
        const selected = value === o.value
        const tone = o.tone ?? 'gray'
        const Icon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-tone={tone === 'gray' ? 'slate' : tone}
            onClick={() => onChange(o.value)}
            className={cn(
              'press-flat inline-flex h-11 min-w-0 items-center justify-center gap-1.5 px-2 text-base font-medium transition-colors sm:px-3.5',
              selected ? ACTIVE[tone] : IDLE[tone],
            )}
          >
            {Icon && <Icon className={cn('h-4 w-4 shrink-0', fullOnPhone && 'hidden sm:block')} />}
            <span className="truncate">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}
