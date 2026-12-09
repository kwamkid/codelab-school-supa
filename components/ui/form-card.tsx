'use client'

// One item in an editable list (hotel, transfer option, add-on …) — owner 10 Dec 2026:
// head = [▾ collapse] [number] [title — usually the name Input] [summary when collapsed] [actions];
// the body folds away so long lists stay short. `autoFocus` (a just-added item): scrolls into view
// and focuses its first field. Look: `.form-card*` in globals.css.

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** scroll a just-added block into view and put the cursor in its first field */
export function focusFirstField(el: HTMLElement | null) {
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.querySelector<HTMLElement>('input:not([type=hidden]), textarea')?.focus({ preventScroll: true })
}

export const FormCard = forwardRef<HTMLDivElement, {
  num?: number
  title: React.ReactNode
  /** short text shown in the head while folded, e.g. "฿1,400 · ต่อคน" */
  summary?: React.ReactNode
  actions?: React.ReactNode
  defaultOpen?: boolean
  autoFocus?: boolean
  children: React.ReactNode
  className?: string
  /** data-row-id — lets a list find a just-added card to focus it */
  rowId?: string
}>(function FormCard({ num, title, summary, actions, defaultOpen = false, autoFocus, children, className, rowId }, ref) {
  const [open, setOpen] = useState(defaultOpen || !!autoFocus)
  const box = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => box.current!)
  useEffect(() => { if (autoFocus) focusFirstField(box.current) }, [autoFocus])

  return (
    <div ref={box} data-row-id={rowId} className={cn('form-card', className)}>
      <div className="form-card-head">
        <Button type="button" variant="ghost" size="icon" className="form-card-toggle" data-open={open} onClick={() => setOpen((o) => !o)} aria-label={open ? 'ย่อ' : 'ขยาย'} aria-expanded={open}>
          <ChevronDown />
        </Button>
        {num != null && <span className="form-card-num num">{num}</span>}
        <div className="min-w-0 flex-1">{title}</div>
        {summary && !open && <span className="form-card-summary">{summary}</span>}
        {actions}
      </div>
      {/* folded = hidden, not unmounted: fields keep their state (a map picker keeps its saved spot) */}
      <div className="form-card-body" hidden={!open}>{children}</div>
    </div>
  )
})
