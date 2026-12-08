// components/ui/notice.tsx
// Inline notice box (info / warning) — one look for "read this before you act" lines on a page.
// <Notice tone="amber" icon={ClipboardCheck} title="…">body</Notice>
// Do not put it inside a Card (no card-in-card).

import type { LucideIcon } from 'lucide-react'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'

const TONES = {
  amber: 'bg-amber-50 border-amber-200 text-amber-900 [&_svg.notice-icon]:text-amber-600',
  blue: 'bg-blue-50 border-blue-200 text-blue-900 [&_svg.notice-icon]:text-blue-600',
  red: 'bg-red-50 border-red-200 text-red-900 [&_svg.notice-icon]:text-red-600',
  gray: 'bg-gray-50 border-gray-200 text-gray-800 [&_svg.notice-icon]:text-gray-500',
} as const

export type NoticeTone = keyof typeof TONES

export function Notice({
  tone = 'blue',
  icon: Icon = Info,
  title,
  action,
  className,
  children,
}: {
  tone?: NoticeTone
  icon?: LucideIcon
  title?: React.ReactNode
  /** button/link on the right — wraps under on phone */
  action?: React.ReactNode
  className?: string
  children?: React.ReactNode
}) {
  return (
    <div className={cn('rounded-xl border px-4 py-3 text-base flex flex-wrap items-start gap-x-3 gap-y-2', TONES[tone], className)}>
      <Icon className="notice-icon h-5 w-5 shrink-0 mt-0.5" />
      <div className="min-w-0 flex-[1_1_16rem]">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </div>
  )
}
