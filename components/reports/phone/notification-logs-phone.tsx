'use client'

// components/reports/phone/notification-logs-phone.tsx — /reports/notification-logs on phones.
// Tap a row = the full message in a sheet. Data and filters stay in the page.

import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormSelect, type FormSelectOption } from '@/components/ui/form-select'
import { Pill } from '@/components/ui/pill'
import { cn } from '@/lib/utils'
import { ReportListTitle, ReportLoading, ReportMore } from './report-blocks'

export interface NotificationLog {
  id: string
  type: string
  recipient_type: string
  recipient_name: string | null
  line_user_id: string | null
  student_name: string | null
  class_name: string | null
  message_preview: string | null
  status: string
  error_message: string | null
  sent_at: string
}

export interface NotificationStats {
  total: number
  success: number
  failed: number
  byType: Record<string, { success: number; failed: number }>
}

const statusPill = (status: string) => (
  <Pill tone={status === 'success' ? 'green' : 'red'} size="sm">{status === 'success' ? 'สำเร็จ' : 'ล้มเหลว'}</Pill>
)

export function NotificationLogsPhone({ loading, stats, logs, total, dateRange, onDateRange, type, typeOptions, status, onFilter, typeLabel, sentAt, onMore }: {
  loading: boolean
  stats: NotificationStats | null
  logs: NotificationLog[]
  total: number
  dateRange?: { from: string; to: string }
  onDateRange: (range: { from: string; to: string } | undefined) => void
  type: string
  typeOptions: FormSelectOption[]
  status: string
  onFilter: (key: 'type' | 'status', value: string) => void
  typeLabel: (type: string) => string
  sentAt: (iso: string) => string
  onMore: () => void
}) {
  const [open, setOpen] = useState<NotificationLog | null>(null)
  const chips = [
    { value: 'all', label: 'ทั้งหมด', count: stats?.total },
    { value: 'success', label: 'สำเร็จ', count: stats?.success },
    { value: 'failed', label: 'ล้มเหลว', count: stats?.failed },
  ]

  return (
    <div className="space-y-3">
      <DateRangePicker value={dateRange} onChange={onDateRange} placeholder="เลือกช่วงวันที่" className="w-full" />
      <FormSelect value={type || 'all'} onValueChange={(v) => onFilter('type', v)} className="w-full bg-card" options={typeOptions} />
      <div className="app-chips" role="group" aria-label="สถานะการส่ง">
        {chips.map((c) => (
          <button key={c.value} type="button" aria-pressed={c.value === (status || 'all')} onClick={() => onFilter('status', c.value)} className="app-chip m-pressable">
            {c.label} {c.count != null && <span className="num opacity-80">{c.count.toLocaleString('th-TH')}</span>}
          </button>
        ))}
      </div>

      {loading && logs.length === 0 ? <ReportLoading /> : (
        <div className={cn('space-y-3', loading && 'opacity-60')}>
          <ReportListTitle title="รายการแจ้งเตือน" count={total} />
          {logs.length === 0 ? <p className="soft-card soft-card-note">ไม่พบข้อมูล</p> : (
            <div className="soft-card">
              {logs.map((log) => (
                <button key={log.id} type="button" onClick={() => setOpen(log)} className="soft-row press-flat">
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      {statusPill(log.status)}
                      <span className="font-semibold">{typeLabel(log.type)}</span>
                    </span>
                    <span className="block truncate">{log.student_name || log.recipient_name || '-'}</span>
                    {log.class_name && <span className="block truncate text-sm text-muted-foreground">{log.class_name}</span>}
                    <span className="block text-sm text-muted-foreground">{sentAt(log.sent_at)}</span>
                  </span>
                  <ChevronRight className="soft-row-chevron" />
                </button>
              ))}
            </div>
          )}
          <ReportMore shown={logs.length} total={total} loading={loading} onMore={onMore} />
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">{typeLabel(open.type)} {statusPill(open.status)}</DialogTitle>
                <DialogDescription>{sentAt(open.sent_at)}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-base">
                {open.error_message && (
                  <div className="tone-block" data-tone="red">
                    <p className="tone-block-title">ส่งไม่สำเร็จ</p>
                    <p className="break-words">{open.error_message}</p>
                  </div>
                )}
                <div className="rounded-2xl bg-muted p-4">
                  <p className="mb-2 text-sm font-medium text-muted-foreground">ข้อความที่ส่ง</p>
                  <p className="whitespace-pre-wrap break-words">{open.message_preview || '-'}</p>
                </div>
                <p>ผู้รับ {open.recipient_name || '-'}</p>
                <p className="break-all text-sm text-muted-foreground">LINE ID: {open.line_user_id || '-'}</p>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
