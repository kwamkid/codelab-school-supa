// components/ui/detail-panel.tsx — detail pages (owner 9 Dec 2026): ONE framed
// sheet split into sections by thin lines, never cards inside cards.
//
// <DetailPanel>
//   <DetailSection title="ผู้ปกครอง" icon={User} action={<EditButton/>}>…</DetailSection>
//   <DetailSection title="นักเรียน">…</DetailSection>
// </DetailPanel>
//
// Inside a section, list items are rows (DetailRow), not boxes.

import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function DetailPanel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('min-w-0 rounded-lg border bg-card divide-y', className)}>{children}</div>
}

export function DetailSection({
  id, title, icon: Icon, action, className, children,
}: {
  /** anchor to scroll to */
  id?: string
  title?: React.ReactNode
  icon?: LucideIcon
  /** right side of the title row (edit icon, add button…) */
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <section id={id} className={cn('min-w-0 space-y-3 p-4 sm:p-5', className)}>
      {(title != null || action != null) && (
        <div className="flex items-center justify-between gap-3">
          {title != null && (
            <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold text-gray-500">
              {Icon && <Icon className="h-4 w-4 shrink-0" />}
              <span className="min-w-0">{title}</span>
            </h2>
          )}
          {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/** One item in a section list (a session, a payment, a note): dot + content + right side, thin line between rows. */
export function DetailRow({
  dotClassName = 'bg-gray-300', right, muted, className, children,
}: {
  dotClassName?: string
  right?: React.ReactNode
  /** cancelled / past — faded */
  muted?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('flex gap-3 py-3 first:pt-0 last:pb-0', muted && 'opacity-60', className)}>
      <span className={cn('mt-2 h-2.5 w-2.5 shrink-0 rounded-full', dotClassName)} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-2">{children}</div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

/** Container for DetailRows (adds the thin dividers). */
export function DetailRows({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('divide-y', className)}>{children}</div>
}
