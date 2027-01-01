'use client'

// − n + quantity control (rooms, extra beds, people). Big touch targets for the LIFF forms.

import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/core'

export function QtyStepper({ value, onChange, min = 0, max = 99, disabled, suffix, className }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; disabled?: boolean; suffix?: string; className?: string
}) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, v)))
  return (
    <div className={cn('inline-flex items-center gap-1', className)}>
      <Button type="button" variant="outline" size="icon" onClick={() => set(value - 1)} disabled={disabled || value <= min} aria-label={tr('ลด')}><Minus className="h-5 w-5" /></Button>
      <span className="num min-w-[3.5rem] text-center text-lg font-semibold">{value}{suffix ? <span className="ml-1 text-base font-normal text-gray-500">{suffix}</span> : null}</span>
      <Button type="button" variant="outline" size="icon" onClick={() => set(value + 1)} disabled={disabled || value >= max} aria-label={tr('เพิ่ม')}><Plus className="h-5 w-5" /></Button>
    </div>
  )
}
