'use client'

// components/reports/phone/report-blocks.tsx — building blocks of the report pages on phones (app shell):
// number tiles, white soft-card blocks, bar rows, "ดูเพิ่ม". Desktop keeps its own cards and tables.

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SkeletonRows } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export type ReportTone = 'blue' | 'orange' | 'aqua' | 'yellow' | 'magenta' | 'green' | 'violet' | 'red' | 'slate'

export const share = (value: number, total: number) => (total > 0 ? Math.round((value / total) * 100) : 0)

export interface ReportTile { label: string; value: React.ReactNode; sub?: React.ReactNode; tone: ReportTone }

/** Two number tiles per row; an odd last tile takes the full row. */
export function ReportTiles({ tiles }: { tiles: ReportTile[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {tiles.map((t) => (
        <div key={t.label} data-tone={t.tone} className="stat-tile min-w-0 !space-y-0.5 !px-3.5 !py-3 odd:last:col-span-2">
          <div className="stat-tile-label truncate">{t.label}</div>
          <div className="stat-tile-value truncate !text-2xl">{t.value}</div>
          {t.sub != null && <div className="text-sm text-muted-foreground">{t.sub}</div>}
        </div>
      ))}
    </div>
  )
}

export function ReportBlock({ title, note, action, className, children }: {
  title: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; className?: string; children: React.ReactNode
}) {
  return (
    <section className={cn('soft-card py-3.5', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug">{title}</h2>
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Label + value over a bar. `detail` makes the row tappable and opens under it. */
export function ReportMeter({ label, value, percent, tone = 'blue', color, detail }: {
  label: React.ReactNode
  value: React.ReactNode
  /** 0–100 */
  percent: number
  tone?: ReportTone
  /** the item's own colour from the data (subject colour); wins over `tone` */
  color?: string | null
  detail?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const row = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 break-words">{label}</span>
        <span className="flex shrink-0 items-center gap-1">
          <span className="font-semibold">{value}</span>
          {detail && <ChevronDown className={cn('size-5 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />}
        </span>
      </span>
      <span className="tone-meter mt-1.5 block" data-tone={tone}>
        <span style={{ width: `${Math.min(100, Math.max(0, percent))}%`, ...(color ? { background: color } : {}) }} />
      </span>
    </>
  )
  if (!detail) return <div className="py-2">{row}</div>
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="press-flat block min-h-11 w-full py-2 text-left">{row}</button>
      {open && <div className="pb-3 pt-1">{detail}</div>}
    </div>
  )
}

/** Colour dot + label on the left, number on the right. */
export function ReportDotRow({ tone, label, value }: { tone: ReportTone; label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5" data-tone={tone}>
      <span className="flex min-w-0 items-center gap-2.5"><span className="tone-dot size-3 shrink-0 rounded-full" />{label}</span>
      <span className="shrink-0">{value}</span>
    </div>
  )
}

export function ReportListTitle({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="pt-2 text-lg font-semibold">
      {title} <span className="num font-normal text-muted-foreground">({count.toLocaleString('th-TH')})</span>
    </h2>
  )
}

export function ReportMore({ shown, total, loading, onMore }: { shown: number; total: number; loading?: boolean; onMore: () => void }) {
  if (total <= shown) return null
  return (
    <Button variant="secondary" className="w-full" disabled={loading} onClick={onMore}>
      {loading ? 'กำลังโหลด...' : `ดูเพิ่ม (เหลืออีก ${(total - shown).toLocaleString('th-TH')})`}
    </Button>
  )
}

export function ReportLoading() {
  return <div className="soft-card py-4"><SkeletonRows count={5} /></div>
}
