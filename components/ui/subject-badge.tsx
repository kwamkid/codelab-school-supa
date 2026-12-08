// components/ui/subject-badge.tsx
// Subject chip in the subject's own colour (subjects.color) — tinted fill + border.
// Same .pill classes/sizes as Pill; colour is data, so it rides in style.
// `wrap` lets long names take up to 2 lines in narrow table cells.

import { cn } from '@/lib/utils'
import type { PillSize } from '@/components/ui/pill'

export function SubjectBadge({ name, color, size = 'xs', wrap, className }: {
  name: string; color?: string | null; size?: PillSize; wrap?: boolean; className?: string
}) {
  const c = color || '#6b7280'
  return (
    <span
      className={cn('pill border max-w-full', size === 'sm' && 'pill-sm', size === 'xs' && 'pill-xs',
        wrap && 'whitespace-normal text-left', className)}
      style={{ backgroundColor: `${c}20`, color: c, borderColor: c }}
    >
      <span className={wrap ? 'line-clamp-2 break-words' : 'truncate'}>{name}</span>
    </span>
  )
}
