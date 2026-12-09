// components/ui/section.tsx
// A titled block WITHOUT a frame — use it around anything that already draws
// its own box (DataTable, KpiCard grids, alert lists). Owner rule 9 Dec 2026:
// never card-in-card (double padding wastes phone width; Card's py-6 left an
// empty band above every wrapped table).
//
// <Section title="รายชื่อผู้ปกครอง" count={120} action={<Button/>}>
//   <DataTable … />
// </Section>

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, Minimize2, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/**
 * `expandable` (owner 9 Dec 2026, dashboard timetable): a "เต็มจอ" button in the
 * title row opens the same block as a full-window sheet (portal to body, z-50 —
 * dialogs opened later are appended after it, so they still open on top) and asks the browser for fullscreen
 * where supported (desktop; iPhone just gets the full-window sheet). Esc / the
 * button / leaving browser fullscreen closes it. Children re-mount when toggled.
 */
function useExpand() {
  const [open, setOpen] = useState(false)
  const weEntered = useRef(false)
  const close = useCallback(() => {
    setOpen(false)
    if (weEntered.current && typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {})
    }
    weEntered.current = false
  }, [])
  const openIt = useCallback(() => {
    setOpen(true)
    const el = document.documentElement
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().then(() => { weEntered.current = true }).catch(() => {})
    }
  }, [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      // a dialog opened on top handles its own Esc
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) close()
    }
    const onFs = () => { if (!document.fullscreenElement && weEntered.current) { weEntered.current = false; setOpen(false) } }
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFs)
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs) }
  }, [open, close])
  return { open, openIt, close }
}

export function Section({
  title,
  icon: Icon,
  iconClassName,
  count,
  description,
  action,
  className,
  expandable,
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
  /** adds a "เต็มจอ" button: the block opens as a full-window sheet */
  expandable?: boolean
  children: React.ReactNode
}) {
  const ex = useExpand()
  const expandBtn = expandable ? (
    <Tooltip label={ex.open ? 'ย่อกลับ (Esc)' : 'ดูเต็มจอ'}>
      <Button variant="outline" size="icon" onClick={ex.open ? ex.close : ex.openIt} aria-label={ex.open ? 'ย่อกลับ' : 'ดูเต็มจอ'}>
        {ex.open ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
      </Button>
    </Tooltip>
  ) : null
  const head = (title != null || action != null || expandBtn) && (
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
          {(action || expandBtn) && <div className="flex flex-wrap items-center gap-2">{action}{expandBtn}</div>}
        </div>
  )
  if (ex.open && typeof document !== 'undefined') {
    return (
      <>
        <section className={cn('min-w-0', className)} />
        {createPortal(
          <div className="section-expanded">
            {head}
            <div className="section-expanded-body">{children}</div>
          </div>,
          document.body,
        )}
      </>
    )
  }
  return (
    <section className={cn('space-y-3 min-w-0', className)}>
      {head}
      {children}
    </section>
  )
}
