'use client'

// components/reports/phone/trial-report-phone.tsx — /reports/trial on phones. Data and filters stay in the page.

import { Phone } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill, type PillTone } from '@/components/ui/pill'
import { thaiDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ReportBlock, ReportDotRow, ReportListTitle, ReportLoading, ReportMeter, ReportMore, ReportTiles, share } from './report-blocks'

export interface TrialStats {
  total: number
  attended: number
  absent: number
  cancelled: number
  converted: number
  attendedRate: number
  conversionRate: number
  byInterestLevel: { high: number; medium: number; low: number; not_interested: number; null: number }
  bySubject: Array<{ subjectId: string; subjectName: string; total: number; converted: number; conversionRate: number }>
  byBranch: Array<{ branchId: string; branchName: string; total: number; attended: number; converted: number; conversionRate: number }>
}

export interface TrialSession {
  id: string
  booking_id: string
  student_name: string
  scheduled_date: string
  start_time: string
  end_time: string
  status: string
  attended: boolean
  interested_level: string | null
  converted: boolean
  feedback: string | null
  subject_name: string | null
  branch_name: string | null
  teacher_name: string | null
  parent_name: string | null
  parent_phone: string | null
  source: string | null
}

const INTEREST: Record<string, { label: string; tone: PillTone }> = {
  high: { label: 'สนใจสูง', tone: 'green' },
  medium: { label: 'สนใจปานกลาง', tone: 'amber' },
  low: { label: 'สนใจน้อย', tone: 'orange' },
  not_interested: { label: 'ไม่สนใจ', tone: 'red' },
}

function statusOf(s: TrialSession): { label: string; tone: PillTone } {
  if (s.converted) return { label: 'ปิดการขาย', tone: 'green' }
  if (s.status === 'attended' || s.attended) return { label: 'เข้าเรียน', tone: 'blue' }
  if (s.status === 'absent') return { label: 'ไม่มา', tone: 'red' }
  if (s.status === 'cancelled') return { label: 'ยกเลิก', tone: 'gray' }
  return { label: 'รอดำเนินการ', tone: 'amber' }
}

export function TrialReportPhone({ loading, stats, sessions, total, dateRange, onDateRange, sourceLabel, onMore }: {
  loading: boolean
  stats: TrialStats | null
  sessions: TrialSession[]
  total: number
  dateRange?: { from: string; to: string }
  onDateRange: (range: { from: string; to: string } | undefined) => void
  sourceLabel: (source: string | null) => string
  onMore: () => void
}) {
  return (
    <div className="space-y-3">
      <DateRangePicker value={dateRange} onChange={onDateRange} placeholder="เลือกช่วงวันที่" className="w-full" />

      {!stats ? (loading && <ReportLoading />) : (
        <div className={cn('space-y-3', loading && 'opacity-60')}>
          <ReportTiles tiles={[
            { label: 'ทดลองเรียน', value: stats.total, sub: 'คน', tone: 'blue' },
            { label: 'เข้าเรียน', value: stats.attended, sub: `${stats.attendedRate}% ของทั้งหมด`, tone: 'aqua' },
            { label: 'ปิดการขาย', value: stats.converted, sub: 'คน', tone: 'green' },
            { label: 'อัตราปิดการขาย', value: `${stats.conversionRate}%`, sub: `${stats.converted} / ${stats.attended} คนที่เข้าเรียน`, tone: 'violet' },
          ]} />

          {stats.total > 0 && (
            <ReportBlock title="จากทดลองถึงสมัครเรียน" note="เทียบกับคนที่จองทดลองทั้งหมด">
              <ReportMeter label="จองทดลอง" value={<><span className="num">{stats.total}</span> คน</>} percent={100} tone="blue" />
              <ReportMeter label="เข้าเรียน" value={<><span className="num">{stats.attended}</span> คน · <span className="num">{stats.attendedRate}%</span></>} percent={stats.attendedRate} tone="aqua" />
              <ReportMeter label="ปิดการขาย" value={<><span className="num">{stats.converted}</span> คน · <span className="num">{share(stats.converted, stats.total)}%</span></>} percent={share(stats.converted, stats.total)} tone="green" />
            </ReportBlock>
          )}

          <ReportBlock title="ระดับความสนใจ" note="จากผู้ที่เข้าทดลองเรียน">
            <ReportDotRow tone="green" label="สนใจสูง" value={<b className="num">{stats.byInterestLevel.high}</b>} />
            <ReportDotRow tone="yellow" label="สนใจปานกลาง" value={<b className="num">{stats.byInterestLevel.medium}</b>} />
            <ReportDotRow tone="orange" label="สนใจน้อย" value={<b className="num">{stats.byInterestLevel.low}</b>} />
            <ReportDotRow tone="red" label="ไม่สนใจ" value={<b className="num">{stats.byInterestLevel.not_interested}</b>} />
            <ReportDotRow tone="slate" label="ยังไม่ประเมิน" value={<b className="num">{stats.byInterestLevel.null}</b>} />
          </ReportBlock>

          <ReportBlock title="แยกตามสาขา" note="ปิดการขาย / คนที่เข้าเรียน">
            {stats.byBranch.length === 0 && <p className="py-2 text-center text-muted-foreground">ไม่มีข้อมูล</p>}
            {stats.byBranch.map((b) => (
              <div key={b.branchId} className="flex items-center justify-between gap-3 py-1.5">
                <BranchBadge branchId={b.branchId} name={b.branchName} />
                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-muted-foreground"><span className="num">{b.converted}/{b.attended}</span> คน</span>
                  <Pill tone={b.conversionRate >= 30 ? 'green' : 'gray'}><span className="num">{b.conversionRate}%</span></Pill>
                </span>
              </div>
            ))}
          </ReportBlock>

          <ReportListTitle title="รายการทดลองเรียน" count={total} />
          {sessions.length === 0 && <p className="soft-card soft-card-note">ไม่พบข้อมูล</p>}
          {sessions.map((s) => {
            const status = statusOf(s)
            const interest = s.interested_level ? INTEREST[s.interested_level] : undefined
            return (
              <article key={s.id} className="soft-card flex items-start gap-3 py-3.5">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <Pill tone={status.tone} size="sm">{status.label}</Pill>
                    <Pill tone={interest?.tone ?? 'gray'} size="sm">{interest?.label ?? 'ยังไม่ประเมิน'}</Pill>
                    {s.branch_name && <BranchBadge name={s.branch_name} size="sm" />}
                  </div>
                  <StudentInfo student={{ name: s.student_name }} show={['nickname']} />
                  <p>
                    {thaiDateLabel(s.scheduled_date)} <span className="num">{s.start_time?.slice(0, 5)}-{s.end_time?.slice(0, 5)}</span>
                    {s.subject_name && ` · ${s.subject_name}`}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {[s.parent_name && `ผู้ปกครอง ${s.parent_name}`, s.source && `ที่มา ${sourceLabel(s.source)}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {s.parent_phone && (
                  <a href={`tel:${s.parent_phone}`} className="tone-btn m-pressable" data-tone="green" aria-label={`โทรหา ${s.parent_name ?? 'ผู้ปกครอง'}`}>
                    <Phone className="size-5" />
                  </a>
                )}
              </article>
            )
          })}
          <ReportMore shown={sessions.length} total={total} loading={loading} onMore={onMore} />
        </div>
      )}
    </div>
  )
}
