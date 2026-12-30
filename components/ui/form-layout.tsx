// components/ui/form-layout.tsx — every admin form (owner 9 Dec 2026, re-UI round 3).
// Same look as detail pages: ONE framed sheet, sections split by lines, never
// cards inside cards. Fields sit in a 2-column grid (1 column on phone).
//
// <FormSheet>
//   <FormSection title="ข้อมูลผู้ปกครอง" icon={User} description="…">
//     <FieldGrid>
//       <Field label="ชื่อ-นามสกุล" required>…<Input/></Field>
//       <Field label="เบอร์โทร" hint="ใช้ค้นหาครอบครัว" span={2}>…</Field>
//     </FieldGrid>
//   </FormSection>
// </FormSheet>
// <FormActions><Button variant="outline">ยกเลิก</Button><Button>บันทึก</Button></FormActions>

import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DetailPanel } from '@/components/ui/detail-panel'

export function FormSheet({ className, children }: { className?: string; children: React.ReactNode }) {
  return <DetailPanel className={className}>{children}</DetailPanel>
}

export function FormSection({
  title, icon: Icon, description, action, className, children,
}: {
  title?: React.ReactNode
  icon?: LucideIcon
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <section className={cn('min-w-0 space-y-4 p-4 sm:p-6', className)}>
      {(title != null || action != null) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title != null && (
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                {Icon && <Icon className="h-5 w-5 shrink-0 text-gray-400" />}
                {title}
              </h2>
            )}
            {description && <p className="mt-0.5 text-gray-500">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/** 2 columns on ≥sm, 1 on phone; `cols={3}` for short fields (date/time/number). */
export function FieldGrid({ cols = 2, className, children }: { cols?: 1 | 2 | 3; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('grid grid-cols-1 gap-x-4 gap-y-4', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-2 lg:grid-cols-3', className)}>
      {children}
    </div>
  )
}

/** Label + control + hint/error. Use inside FieldGrid; `span` = how many columns it takes. */
export function Field({
  label, required, hint, error, span, className, children,
}: {
  label?: React.ReactNode
  required?: boolean
  hint?: React.ReactNode
  error?: React.ReactNode
  span?: 1 | 2 | 3 | 'full'
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('min-w-0 space-y-1.5',
      span === 2 && 'sm:col-span-2', span === 3 && 'sm:col-span-2 lg:col-span-3', span === 'full' && 'col-span-full', className)}>
      {label != null && (
        <div className="font-medium text-gray-700 dark:text-gray-200">
          {label}{required && <span className="ml-0.5 text-red-500">*</span>}
        </div>
      )}
      {children}
      {error ? <p className="text-sm text-red-600">{error}</p> : hint ? <p className="text-sm text-gray-500">{hint}</p> : null}
    </div>
  )
}

/** Save/cancel row under a form — sticks to the bottom of the scroll area so it is always reachable. */
export function FormActions({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={cn('form-actions sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-1 py-3 backdrop-blur pb-safe', className)}>
      {children}
    </div>
  )
}
