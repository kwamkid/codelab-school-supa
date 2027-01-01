'use client'

// One tappable choice in a row of choices (filters, presets, days, students).
//   <Chip on={level === 'all'} onClick={() => setLevel('all')}>ทั้งหมด</Chip>
// `soft` = tinted instead of solid when chosen (chips that hold a logo or a coloured dot) · `size="sm"` = crowded rows.
// Many answers from one list → ToggleChips · joined buttons, one of N → SegmentedControl. Styles: .chip* in globals.css.

import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  on?: boolean
  soft?: boolean
  size?: 'md' | 'sm'
}

export const Chip = forwardRef<HTMLButtonElement, ChipProps>(({ on = false, soft, size = 'md', className, type = 'button', ...props }, ref) => (
  <button ref={ref} type={type} aria-pressed={on} className={cn('chip press-flat', soft && 'chip-soft', size === 'sm' && 'chip-sm', className)} {...props} />
))
Chip.displayName = 'Chip'
