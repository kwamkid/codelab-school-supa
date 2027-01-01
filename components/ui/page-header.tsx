import Link from 'next/link'
import { ArrowLeft, LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/core'

interface PageHeaderProps {
  title: string
  description?: React.ReactNode
  icon?: LucideIcon
  iconColor?: string
  /** status pill etc. — sits on the line under the title, before the description */
  badge?: React.ReactNode
  action?: React.ReactNode
  /** แสดงลูกศรย้อนกลับหน้าชื่อหน้า (บรรทัดเดียวกับ title) */
  backHref?: string
  className?: string
}

/**
 * Page title row (owner re-design 10 Dec 2026): [← back] [icon tile] [title / badge · description] … [actions].
 * Everything is centred on one axis — the old 30px title wrapped to two lines with the badge floating in
 * its middle and the buttons centred on something else. Title 20/24px, badge on the meta line.
 * Wraps instead of squeezing: the title block keeps ≥14rem, actions drop under it when there is no room.
 * Never wrap PageHeader in your own justify-between row — buttons go in `action`.
 * Look: `.page-header*` in globals.css.
 */
export function PageHeader({ title, description, icon: Icon, iconColor = 'text-blue-500', badge, action, backHref, className }: PageHeaderProps) {
  return (
    <div className={cn('page-header', className)}>
      <div className="page-header-main">
        {backHref && (
          <Button asChild variant="ghost" size="icon" className="page-header-back shrink-0 -ml-2">
            <Link href={backHref} aria-label={tr('ย้อนกลับ')}>
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
        )}
        {Icon && (
          <span className="page-header-icon">
            <Icon className={cn('h-5 w-5', iconColor)} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="page-header-title">{title}</h1>
          {(badge || description) && (
            <div className="page-header-meta">
              {badge}
              {description && <div className="min-w-0">{description}</div>}
            </div>
          )}
        </div>
      </div>
      {action && <div className="page-header-actions">{action}</div>}
    </div>
  )
}
