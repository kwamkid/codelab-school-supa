// components/ui/rate-cell.tsx
// ช่องตาราง % แบบ heatmap — 0% = แดงอ่อน, มากขึ้น = เขียวเข้มขึ้น, total 0 = '–'
// ใช้กับ conversion / เช็คชื่อ / feedback ในหน้ารายงาน · rateBg() ใช้ทำสีที่อื่นได้

import { TableCell } from '@/components/ui/table'
import { percent } from '@/lib/format'
import type { DataTableColumn } from '@/components/ui/data-table'
import { cn } from '@/lib/utils'

export function rateBg(p: number): string {
  return p === 0 ? 'rgba(239,68,68,0.12)' : `rgba(16,185,129,${(0.12 + p / 160).toFixed(2)})`
}

/** DataTable heatmap: `cellStyle: (r) => rateCellStyle(r.done, r.total)` + `render: (r) => <RateText value total />` */
export function rateCellStyle(value: number, total: number): React.CSSProperties | undefined {
  const p = percent(value, total)
  return p == null ? undefined : { backgroundColor: rateBg(p) }
}

/** the % text of a rate cell ('–' when total is 0); on phone cards it carries its own heatmap pill */
export function RateText({ value, total }: { value: number; total: number }) {
  const p = percent(value, total)
  if (p == null) return <span className="text-gray-400">–</span>
  return <span className="num">{p}%</span>
}

/** RateText with its own coloured pill — for `mobileRender` (cards have no cell background) */
export function RateBadge({ value, total }: { value: number; total: number }) {
  const p = percent(value, total)
  if (p == null) return <span className="text-gray-400">–</span>
  return <span className="num rounded-md px-2 py-0.5" style={{ backgroundColor: rateBg(p) }}>{p}%</span>
}

export function RateCell({ value, total, className }: { value: number; total: number; className?: string }) {
  const p = percent(value, total)
  if (p == null) return <TableCell className={cn('text-center text-gray-400', className)}>–</TableCell>
  return (
    <TableCell className={cn('num text-center', className)} style={{ backgroundColor: rateBg(p) }}>
      {p}%
    </TableCell>
  )
}

/** DataTable heatmap % column: `get` returns [value, total]; `footer` = [value, total] for the totals row.
 *  Desktop = coloured cell, phone card = coloured pill, sorts by the percentage. */
export function rateColumn<T>(
  key: string,
  label: string,
  get: (r: T) => [number, number],
  opts: { footer?: [number, number]; defaultWidth?: number } = {},
): DataTableColumn<T> {
  const { footer, defaultWidth = 100 } = opts
  return {
    key, label, align: 'center', defaultWidth,
    sortValue: (r) => { const [v, t] = get(r); return percent(v, t) },
    cellStyle: (r) => rateCellStyle(...get(r)),
    render: (r) => { const [v, t] = get(r); return <RateText value={v} total={t} /> },
    mobileRender: (r) => { const [v, t] = get(r); return <RateBadge value={v} total={t} /> },
    ...(footer ? { footer: <RateText value={footer[0]} total={footer[1]} />, footerStyle: () => rateCellStyle(footer[0], footer[1]) } : {}),
  }
}
