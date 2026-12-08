// components/ui/section.tsx
// A titled block WITHOUT a frame — use it around anything that already draws
// its own box (DataTable, KpiCard grids, alert lists). Owner rule 9 Dec 2026:
// never card-in-card (double padding wastes phone width; Card's py-6 left an
// empty band above every wrapped table).
//
// <Section title="รายชื่อผู้ปกครอง" count={120} action={<Button/>}>
//   <DataTable … />
// </Section>

import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Section({
  title,
  icon: Icon,
  iconClassName,
  count,
  description,
  action,
  className,
  children,
}: {
  title?: React.ReactNode
  icon?: LucideIcon
  iconClassName?: string
  /** shown as "(120)" after the title */
  count?: number
  description?: React.ReactNode
  /** right side of the title row (buttons, search, filters) — wraps under on phone */
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  const hasHead = title != null || action != null
  return (
    <section className={cn('space-y-3 min-w-0', className)}>
      {hasHead && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {title != null && (
            <div className="min-w-0 flex-[1_1_14rem]">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                {Icon && <Icon className={cn('h-5 w-5 shrink-0', iconClassName)} />}
                <span className="min-w-0">{title}</span>
                {count != null && <span className="num font-normal text-muted-foreground">({count.toLocaleString('th-TH')})</span>}
              </h2>
              {description && <p className="text-muted-foreground mt-0.5">{description}</p>}
            </div>
          )}
          {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
