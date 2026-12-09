// components/ui/subject-badge.tsx
// Subject chip in the subject's own colour (subjects.color) — tinted fill + border.
// Same .pill classes/sizes as Pill; colour is data, so it rides in style.
// `wrap` lets long names take up to 2 lines in narrow table cells.
// Always has a tooltip with the full name (owner 9 Dec 2026: names get cut in narrow cells).

import { cn } from '@/lib/utils'
import type { PillSize } from '@/components/ui/pill'
import { Tooltip } from '@/components/ui/tooltip'

export function SubjectBadge({ name, color, size = 'xs', wrap, className }: {
  name: string; color?: string | null; size?: PillSize; wrap?: boolean; className?: string
}) {
  const c = color || '#6b7280'
  return (
    <Tooltip label={name}>
    <span
      className={cn('pill border max-w-full', size === 'sm' && 'pill-sm', size === 'xs' && 'pill-xs',
        wrap && 'whitespace-normal text-left', className)}
      style={{ backgroundColor: `${c}20`, color: c, borderColor: c }}
    >
      <span className={wrap ? 'line-clamp-2 break-words' : 'truncate'}>{name}</span>
    </span>
    </Tooltip>
  )
}
