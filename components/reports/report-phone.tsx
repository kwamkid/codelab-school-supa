'use client'

// components/reports/report-phone.tsx — report pages on phones (app shell). Look: `.report-*` in globals.css.
//   • ReportTable — a DataTable on desktop; on phones one line per row (title · small note · main number),
//                   tap = every other column. Same `columns` for both, so numbers never differ.
//   • ReportChips — one-tap filter row
//   • ReportFold  — long explanation, closed until tapped (phones only)

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DataTable, type DataTableProps } from '@/components/ui/data-table'
import { useIsAppShell } from '@/hooks/useMediaQuery'
import { formatNumber } from '@/lib/format'

export interface ReportPhoneRow<T> {
  title: (row: T) => React.ReactNode
  note?: (row: T) => React.ReactNode
  value?: (row: T) => React.ReactNode
  /** column keys the line shows already */
  hide?: string[]
  /** the whole line is a link (nothing to open) */
  href?: (row: T) => string
  /** under the opened columns: buttons, child rows */
  more?: (row: T) => React.ReactNode
  /** main number of the totals line (columns with `footer`) */
  total?: React.ReactNode
  filter?: (row: T) => boolean
  /** rows before "ดูทั้งหมด" */
  limit?: number
}

export function ReportTable<T>({ phone, ...table }: DataTableProps<T> & { phone: ReportPhoneRow<T> }) {
  const isPhone = useIsAppShell()
  return isPhone ? <PhoneRows table={table} phone={phone} /> : <DataTable {...table} />
}

function PhoneRows<T>({ table, phone }: { table: DataTableProps<T>; phone: ReportPhoneRow<T> }) {
  const { columns, data, getRowId, emptyMessage = 'ไม่มีข้อมูล' } = table
  const [openId, setOpenId] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const rows = phone.filter ? data.filter(phone.filter) : data
  const limit = phone.limit ?? 8
  // never hide one or two rows behind a button
  const shown = all || rows.length <= limit + 2 ? rows : rows.slice(0, limit)
  const details = columns.filter((c) => c.label && !phone.hide?.includes(c.key))
  const footers = columns.filter((c) => c.footer !== undefined && !phone.hide?.includes(c.key))

  if (!rows.length) return <p className="soft-card-note">{emptyMessage}</p>

  const line = (title: React.ReactNode, note: React.ReactNode, value: React.ReactNode) => (
    <>
      <span className="min-w-0 flex-1">
        <span className="report-row-title">{title}</span>
        {note && <span className="report-row-note">{note}</span>}
      </span>
      {value != null && <span className="report-row-value">{value}</span>}
    </>
  )

  const fold = (id: string, title: React.ReactNode, note: React.ReactNode, value: React.ReactNode, body: () => React.ReactNode) => (
    <div key={id} className="report-row-box">
      <button type="button" className="report-row" aria-expanded={openId === id} onClick={() => setOpenId(openId === id ? null : id)}>
        {line(title, note, value)}
        <ChevronDown className="care-summary-chevron" />
      </button>
      {openId === id && <div className="report-details">{body()}</div>}
    </div>
  )

  return (
    <div>
      {shown.map((row, i) => {
        const id = getRowId(row)
        if (phone.href) {
          return (
            <div key={id} className="report-row-box">
              <Link href={phone.href(row)} className="report-row">
                {line(phone.title(row), phone.note?.(row), phone.value?.(row))}
                <ChevronRight className="soft-row-chevron" />
              </Link>
            </div>
          )
        }
        return fold(id, phone.title(row), phone.note?.(row), phone.value?.(row), () => (
          <>
            {details.map((c) => (
              <div key={c.key} className="report-detail">
                <span className="report-detail-label">{c.label}</span>
                <div className="min-w-0 text-right">{(c.mobileRender ?? c.render)(row, i)}</div>
              </div>
            ))}
            {phone.more?.(row)}
          </>
        ))
      })}
      {footers.length > 0 && fold('__total', 'รวมทั้งหมด', null, phone.total, () => footers.map((c) => (
        <div key={c.key} className="report-detail">
          <span className="report-detail-label">{c.label}</span>
          <div className="min-w-0 text-right">{typeof c.footer === 'function' ? c.footer(data) : c.footer}</div>
        </div>
      )))}
      {shown.length < rows.length && (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => setAll(true)}>
          {`ดูทั้งหมด (${formatNumber(rows.length)})`}
        </Button>
      )}
    </div>
  )
}

export function ReportChips<V extends string>({ label, options, value, onChange }: {
  label: string
  options: { value: V; label: React.ReactNode }[]
  value: V
  onChange: (value: V) => void
}) {
  return (
    <div className="app-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className="app-chip m-pressable">
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ReportFold({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="soft-card lg:hidden">
      <button type="button" className="care-summary font-semibold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDown className="care-summary-chevron" />
      </button>
      {open && <div className="space-y-2 pb-4 text-muted-foreground">{children}</div>}
    </div>
  )
}
