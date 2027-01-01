'use client'

// A bigger choice with a line of explanation under it (มา / ไม่มา, รู้วันกลับ / ยังไม่รู้). Put 2-3 in a grid.
//   <ChoiceCard on={mode === 'open'} tone="yellow" onClick={…} title="ยังไม่รู้วันกลับ" note="พักไว้ก่อน" />
// Styles: .choice-card in globals.css, colours from the central tones.

import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ChoiceCard({ on, onClick, title, note, icon: Icon, tone = 'blue', disabled, className }: {
  on: boolean
  onClick: () => void
  title: React.ReactNode
  note?: React.ReactNode
  icon?: LucideIcon
  tone?: 'blue' | 'orange' | 'yellow' | 'green' | 'red' | 'slate'
  disabled?: boolean
  className?: string
}) {
  return (
    <button type="button" aria-pressed={on} data-tone={tone} disabled={disabled} onClick={onClick} className={cn('choice-card press-flat', Icon && 'choice-card-icon', className)}>
      {Icon && <Icon className="size-6" />}
      <span className="font-semibold">{title}</span>
      {note && <span className="choice-card-note">{note}</span>}
    </button>
  )
}
