'use client'

// components/reports/phone/enrollment-report-phone.tsx — /reports/enrollment on phones. Data and filters stay in the page.

import Link from 'next/link'
import { Phone } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill, type PillTone } from '@/components/ui/pill'
import { bangkokParts, thaiDateLabel } from '@/lib/format'
import { cn, formatCurrency } from '@/lib/utils'
import { ReportBlock, ReportDotRow, ReportListTitle, ReportLoading, ReportMeter, ReportMore, ReportTiles, share, type ReportTone } from './report-blocks'

export interface EnrollmentStats {
  total: number
  fromTrial: number
  walkIn: number
  byPaymentStatus: { paid: number; partial: number; pending: number }
  byStatus: { active: number; completed: number; dropped: number; transferred: number }
  totalRevenue: number
  paidRevenue: number
  pendingRevenue: number
  bySubject: Array<{ subjectId: string; subjectName: string; total: number; revenue: number }>
  byBranch: Array<{ branchId: string; branchName: string; total: number; fromTrial: number; revenue: number }>
}

export interface Enrollment {
  id: string
  student_name: string
  student_nickname: string | null
  class_name: string
  subject_name: string | null
  branch_name: string | null
  enrolled_at: string
  status: string
  payment_status: string
  final_price: number
  paid_amount: number
  from_trial: boolean
  parent_name: string | null
  parent_phone: string | null
}

const STATUS: Record<string, { label: string; tone: PillTone }> = {
  active: { label: 'กำลังเรียน', tone: 'green' },
  completed: { label: 'เรียนจบ', tone: 'blue' },
  dropped: { label: 'ยกเลิก', tone: 'red' },
  transferred: { label: 'โอนย้าย', tone: 'amber' },
}
const PAYMENT: Record<string, { label: string; tone: PillTone }> = {
  paid: { label: 'ชำระแล้ว', tone: 'green' },
  partial: { label: 'ชำระบางส่วน', tone: 'amber' },
  pending: { label: 'รอชำระ', tone: 'red' },
}
const TONES: ReportTone[] = ['blue', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'violet', 'red']

export type SubjectSort = 'revenue' | 'students'

export function EnrollmentReportPhone({ loading, stats, enrollments, total, dateRange, onDateRange, subjectSort, onSubjectSort, onMore }: {
  loading: boolean
  stats: EnrollmentStats | null
  enrollments: Enrollment[]
  total: number
  dateRange?: { from: string; to: string }
  onDateRange: (range: { from: string; to: string } | undefined) => void
  subjectSort: SubjectSort
  onSubjectSort: (sort: SubjectSort) => void
  onMore: () => void
}) {
  const subjectValue = (s: { revenue: number; total: number }) => (subjectSort === 'revenue' ? s.revenue : s.total)
  const subjects = [...(stats?.bySubject ?? [])].sort((a, b) => subjectValue(b) - subjectValue(a))
  const people = (n: number, of: number) => <><b className="num">{n}</b> คน <span className="num text-muted-foreground">{share(n, of)}%</span></>

  return (
    <div className="space-y-3">
      <DateRangePicker value={dateRange} onChange={onDateRange} placeholder="เลือกช่วงวันที่" className="w-full" />

      {!stats ? (loading && <ReportLoading />) : (
        <div className={cn('space-y-3', loading && 'opacity-60')}>
          <ReportTiles tiles={[
            { label: 'สมัครเรียน', value: stats.total, sub: 'คน', tone: 'blue' },
            { label: 'รายได้รวม', value: formatCurrency(stats.totalRevenue), sub: `ชำระแล้ว ${formatCurrency(stats.paidRevenue)}`, tone: 'green' },
            { label: 'มาจากทดลอง', value: stats.fromTrial, sub: `${share(stats.fromTrial, stats.total)}% ของทั้งหมด`, tone: 'aqua' },
            { label: 'Walk-in / ตรง', value: stats.walkIn, sub: `${share(stats.walkIn, stats.total)}% ของทั้งหมด`, tone: 'orange' },
          ]} />

          <ReportBlock title="สถานะการชำระเงิน">
            <ReportDotRow tone="green" label="ชำระแล้ว" value={people(stats.byPaymentStatus.paid, stats.total)} />
            <ReportDotRow tone="yellow" label="ชำระบางส่วน" value={people(stats.byPaymentStatus.partial, stats.total)} />
            <ReportDotRow tone="red" label="รอชำระ" value={people(stats.byPaymentStatus.pending, stats.total)} />
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-3">
              <span>ยอดค้างชำระ</span>
              <b className="num tone-ink" data-tone="red">{formatCurrency(stats.pendingRevenue)}</b>
            </div>
          </ReportBlock>

          <ReportBlock title="แยกตามสาขา">
            {stats.byBranch.length === 0 && <p className="py-2 text-center text-muted-foreground">ไม่มีข้อมูล</p>}
            {stats.byBranch.map((b) => (
              <div key={b.branchId} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 space-y-1">
                  <BranchBadge branchId={b.branchId} name={b.branchName} />
                  <span className="block text-sm text-muted-foreground">จากทดลอง <span className="num">{b.fromTrial}</span> คน</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold"><span className="num">{b.total}</span> คน</span>
                  <span className="num block text-sm text-muted-foreground">{formatCurrency(b.revenue)}</span>
                </span>
              </div>
            ))}
          </ReportBlock>

          {subjects.length > 0 && (
            <ReportBlock title="แยกตามวิชา">
              <div className="mb-2 grid grid-cols-2 gap-2" role="group" aria-label="เรียงตาม">
                {([['revenue', 'ตามรายได้'], ['students', 'ตามจำนวนคน']] as const).map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={subjectSort === value} onClick={() => onSubjectSort(value)} className="app-chip m-pressable justify-center !bg-muted aria-pressed:!bg-foreground">
                    {label}
                  </button>
                ))}
              </div>
              {subjects.map((s, i) => (
                <ReportMeter
                  key={s.subjectId}
                  label={<>{s.subjectName} <span className="whitespace-nowrap text-sm text-muted-foreground">
                    {subjectSort === 'revenue' ? <><span className="num">{s.total}</span> คน</> : <span className="num">{formatCurrency(s.revenue)}</span>}
                  </span></>}
                  value={subjectSort === 'revenue' ? <span className="num">{formatCurrency(s.revenue)}</span> : <><span className="num">{s.total}</span> คน</>}
                  percent={share(subjectValue(s), subjectValue(subjects[0]))}
                  tone={TONES[i] ?? 'slate'}
                />
              ))}
            </ReportBlock>
          )}

          <ReportListTitle title="รายการสมัครเรียน" count={total} />
          {enrollments.length === 0 && <p className="soft-card soft-card-note">ไม่พบข้อมูล</p>}
          {enrollments.map((e) => {
            const status = STATUS[e.status] ?? { label: e.status, tone: 'gray' as const }
            const payment = PAYMENT[e.payment_status] ?? { label: e.payment_status, tone: 'gray' as const }
            return (
              <article key={e.id} className="soft-card flex items-start gap-3">
                <Link href={`/enrollments/${e.id}`} className="m-pressable block min-w-0 flex-1 space-y-2 py-3.5">
                  <span className="flex flex-wrap gap-1.5">
                    <Pill tone={payment.tone} size="sm">{payment.label}</Pill>
                    <Pill tone={status.tone} size="sm">{status.label}</Pill>
                    <Pill tone={e.from_trial ? 'teal' : 'gray'} size="sm">{e.from_trial ? 'จากทดลอง' : 'Walk-in'}</Pill>
                    {e.branch_name && <BranchBadge name={e.branch_name} size="sm" />}
                  </span>
                  <StudentInfo student={{ name: e.student_name, nickname: e.student_nickname }} show={['nickname']} />
                  <span className="block">
                    <span className="block font-medium">{e.subject_name || e.class_name}</span>
                    {e.subject_name && <span className="block break-words text-sm text-muted-foreground">{e.class_name}</span>}
                  </span>
                  <span className="block">
                    <b className="num">{formatCurrency(e.final_price)}</b>
                    {e.paid_amount > 0 && e.paid_amount < e.final_price && (
                      <span className="text-sm text-muted-foreground"> · ชำระแล้ว <span className="num">{formatCurrency(e.paid_amount)}</span></span>
                    )}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    สมัคร {thaiDateLabel(bangkokParts(e.enrolled_at).date)}{e.parent_name && ` · ผู้ปกครอง ${e.parent_name}`}
                  </span>
                </Link>
                {e.parent_phone && (
                  <a href={`tel:${e.parent_phone}`} className="tone-btn m-pressable mt-3.5" data-tone="green" aria-label={`โทรหา ${e.parent_name ?? 'ผู้ปกครอง'}`}>
                    <Phone className="size-5" />
                  </a>
                )}
              </article>
            )
          })}
          <ReportMore shown={enrollments.length} total={total} loading={loading} onMore={onMore} />
        </div>
      )}
    </div>
  )
}
