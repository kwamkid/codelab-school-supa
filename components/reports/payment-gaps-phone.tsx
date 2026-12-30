'use client'

// components/reports/payment-gaps-phone.tsx — /reports/payment-gaps on phones (app shell): search, status and
// branch chips, one card per enrollment. State stays in the page; desktop shows the DataTable.

import { useState } from 'react'
import Link from 'next/link'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { Pill } from '@/components/ui/pill'
import { SearchInput } from '@/components/ui/search-input'
import { ReportChips, ReportFold } from '@/components/reports/report-phone'
import { formatBaht, formatNumber, thaiDateLabel, thaiMonthLabel } from '@/lib/format'

export interface GapRow {
  id: string
  kind: 'unrecorded' | 'unpaid'
  paymentStatus: string
  enrollmentStatus: string
  studentName: string
  studentNickname: string | null
  parentName: string | null
  parentPhone: string | null
  branchId: string
  branchName: string
  classId: string
  classCode: string
  subject: string
  classStatus: string
  enrolledAt: string
  paidDate: string | null
  paymentMethod: string | null
  finalPrice: number
  paidAmount: number
  gap: number
  transactions: number
  classStart: string | null
  classEnd: string | null
  sessionsTotal: number
  sessionsDone: number
  attended: number
}

export type GapTab = 'unrecorded' | 'unpaid' | 'all'

export const METHOD_LABEL: Record<string, string> = {
  cash: 'เงินสด', transfer: 'โอน', bank_transfer: 'โอน', credit: 'บัตรเครดิต', credit_card: 'บัตรเครดิต', promptpay: 'พร้อมเพย์',
}

export function ProgressCell({ row, today }: { row: GapRow; today: string }) {
  const total = row.sessionsTotal || 0
  const done = Math.min(row.sessionsDone, total || row.sessionsDone)
  const finished = !!row.classEnd && row.classEnd < today
  const p = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="min-w-[140px]">
      <div className="flex items-center gap-2">
        <span className="num font-medium">{done}/{total || '?'} ครั้ง</span>
        <Pill tone={finished ? 'gray' : done === 0 ? 'blue' : 'emerald'}>
          {finished ? 'จบแล้ว' : done === 0 ? 'ยังไม่เริ่ม' : 'กำลังเรียน'}
        </Pill>
      </div>
      <div className="h-1.5 mt-1 rounded-full bg-gray-100 overflow-hidden">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${p}%` }} />
      </div>
      <div className="text-gray-500 mt-0.5">เด็กมาเรียน {row.attended} ครั้ง</div>
    </div>
  )
}

const STEP = 20

export function PaymentGapsPhone({
  rows, today, tab, onTab, stats, branch, onBranch, branchOptions, search, onSearch, byMonth, note,
}: {
  rows: GapRow[]
  today: string
  tab: GapTab
  onTab: (tab: GapTab) => void
  stats: Record<GapTab, { count: number; sum: number }>
  branch: string
  onBranch: (id: string) => void
  branchOptions: { value: string; label: string }[]
  search: string
  onSearch: (text: string) => void
  byMonth: { m: string; count: number; sum: number }[]
  note?: React.ReactNode
}) {
  // any filter change starts the list over
  const key = [tab, branch, search].join('|')
  const [more, setMore] = useState({ key: '', limit: STEP })
  const limit = more.key === key ? more.limit : STEP
  const chip = (value: GapTab, label: string) => ({ value, label: <>{label} <span className="num opacity-80">{stats[value].count}</span></> })

  return (
    <div className="space-y-3">
      <SearchInput value={search} onChange={onSearch} placeholder="ค้นหานักเรียน ผู้ปกครอง คอร์ส" className="app-search" />
      <ReportChips label="สถานะยอดเงิน" value={tab} onChange={onTab}
        options={[chip('unrecorded', 'ยังไม่ได้ลงยอด'), chip('unpaid', 'ค้างชำระ'), chip('all', 'ทั้งหมด')]} />
      {branchOptions.length > 2 && <ReportChips label="สาขา" value={branch} onChange={onBranch} options={branchOptions} />}

      <div className="enroll-due" data-tone={tab === 'unpaid' ? 'red' : 'orange'}>
        <span className="font-medium">ยอดที่ขาดรวม</span>
        <span className="num text-xl font-bold">{formatBaht(stats[tab].sum)}</span>
      </div>

      {note && <ReportFold title="ทำไมถึงขึ้นรายการนี้">{note}</ReportFold>}
      {byMonth.length > 1 && (
        <ReportFold title="แยกตามเดือนที่ลงทะเบียน">
          {byMonth.map((x) => (
            <div key={x.m} className="report-detail">
              <span>{thaiMonthLabel(x.m)} · <span className="num">{x.count}</span> รายการ</span>
              <span className="num font-medium text-foreground">{formatBaht(x.sum)}</span>
            </div>
          ))}
        </ReportFold>
      )}

      {rows.length === 0 && <p className="soft-card soft-card-note">ไม่มีรายการ</p>}
      {rows.slice(0, limit).map((r) => <GapCard key={r.id} row={r} today={today} />)}

      {rows.length > limit && (
        <Button variant="secondary" className="w-full" onClick={() => setMore({ key, limit: limit + STEP })}>
          {`ดูเพิ่ม (เหลืออีก ${formatNumber(rows.length - limit)})`}
        </Button>
      )}
    </div>
  )
}

function GapCard({ row: r, today }: { row: GapRow; today: string }) {
  return (
    <Link href={`/enrollments/${r.id}`} className="soft-card class-card class-card-main m-pressable">
      <span className="flex min-w-0 items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block break-words text-lg font-bold leading-snug">{r.studentNickname || r.studentName}</span>
          <span className="block break-words text-sm text-muted-foreground">{r.parentName || '—'}{r.parentPhone && <> · <span className="num">{r.parentPhone}</span></>}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="num block text-lg font-bold leading-snug text-orange-600 dark:text-orange-400">{formatBaht(r.gap)}</span>
          <span className="block text-sm text-muted-foreground">จาก <span className="num">{formatBaht(r.finalPrice)}</span></span>
        </span>
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
        <BranchBadge branchId={r.branchId} name={r.branchName} size="sm" />
        {r.kind === 'unpaid' && <Pill tone="red" size="sm">ค้างชำระ</Pill>}
      </span>
      <span className="min-w-0 break-words font-medium">{r.subject}</span>
      <ProgressCell row={r} today={today} />
      <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        <span>ลงทะเบียน {thaiDateLabel(r.enrolledAt)}</span>
        {r.paidDate && <span>จ่าย {thaiDateLabel(r.paidDate)}{r.paymentMethod && ` (${METHOD_LABEL[r.paymentMethod] ?? r.paymentMethod})`}</span>}
      </span>
    </Link>
  )
}
