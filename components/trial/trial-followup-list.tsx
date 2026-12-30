'use client'

// แท็บ "ควรโทรตาม" ในหน้า /trial — คนที่มาทดลองเรียนแล้วแต่ครอบครัวยังไม่สมัครคอร์สใดเลย
// หลังวันทดลอง (จับคู่ด้วยเบอร์โทร กติกาเดียวกับ conversion ในรายงานผู้บริหาร) · 1 แถวต่อเด็กต่อการจอง
// ไม่รวมการจองที่ยกเลิก/ลงทะเบียนแล้ว · API จำกัดให้แอดมินสาขาเห็นเฉพาะสาขาตัวเอง
// ข้อมูลจาก /api/admin/trial/followups → RPC get_trial_followups

import Link from 'next/link'
import { Eye, Phone, PhoneCall } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { FormSelect } from '@/components/ui/form-select'
import { InfoTip } from '@/components/ui/info-tip'
import { Pill, type PillTone } from '@/components/ui/pill'
import { thaiDateLabel } from '@/lib/format'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { RowActions, RowAction } from '@/components/ui/row-actions'
import { BranchBadge } from '@/components/ui/branch-badge'
import { SkeletonRows } from '@/components/ui/skeleton'
import { useShowMore } from '@/components/trial/trial-booking-cards'
import { useIsAppShell } from '@/hooks/useMediaQuery'
import { ContactLogButton, realContactNote, useTrialContactSummary } from '@/components/trial/contact-log'

export interface TrialFollowup {
  sessionId: string
  bookingId: string
  parentName: string
  parentPhone: string
  studentName: string
  subject: string
  subjectColor?: string | null
  branchId: string
  branchName: string
  teacher: string | null
  trialDate: string
  /** มาทดลองกี่ครั้งใน booking นี้ (แถวนี้ = ครั้งล่าสุด) */
  trialCount: number
  daysAgo: number
  interestedLevel: 'high' | 'medium' | 'low' | 'not_interested' | null
  feedback: string | null
  contactNote: string | null
  source: string
  existingCustomer: boolean
  /** ผลการติดต่อล่าสุด (บันทึกที่หน้า /followups) — null = ยังไม่ติดต่อ */
  followup: { status: 'contacted' | 'no_answer'; reason: string | null; by: string | null; at: string } | null
}

export const FOLLOWUP_DAY_OPTIONS = [
  { value: '30', label: '30 วันล่าสุด' },
  { value: '60', label: '60 วันล่าสุด' },
  { value: '120', label: '120 วันล่าสุด' },
  { value: '365', label: '1 ปีล่าสุด' },
  { value: '3650', label: 'ทั้งหมด' },
]

const INTEREST: Record<string, { label: string; tone: PillTone }> = {
  high: { label: 'สนใจมาก', tone: 'emerald' },
  medium: { label: 'สนใจ', tone: 'blue' },
  low: { label: 'สนใจน้อย', tone: 'amber' },
  not_interested: { label: 'ไม่สนใจ', tone: 'gray' },
}

/** ป้ายความเร่งด่วนจากจำนวนวันหลังทดลองเรียน */
function urgency(daysAgo: number): { label: string; tone: PillTone } {
  if (daysAgo <= 7) return { label: 'ควรโทรเลย', tone: 'red' }
  if (daysAgo <= 30) return { label: 'ยังทัน', tone: 'amber' }
  return { label: 'นานแล้ว', tone: 'gray' }
}

interface Props {
  rows: TrialFollowup[]
  loading: boolean
  days: string
  onDaysChange: (v: string) => void
  searchTerm: string
  showBranch: boolean
}

export function TrialFollowupList({ rows, loading, days, onDaysChange, searchTerm, showBranch }: Props) {
  const isPhone = useIsAppShell()
  const { summary: contactSummary, reload: reloadContactSummary } = useTrialContactSummary()
  const q = searchTerm.trim().toLowerCase()
  const list = q
    ? rows.filter((r) => [r.parentName, r.parentPhone, r.studentName, r.subject].some((v) => v?.toLowerCase().includes(q)))
    : rows

  const columns: DataTableColumn<TrialFollowup>[] = [
    {
      key: 'trialDate', label: 'วันที่ทดลอง', defaultWidth: 170, sortValue: (r) => r.trialDate,
      render: (r) => {
        const u = urgency(r.daysAgo)
        return (
          <div className="num whitespace-nowrap">
            <div>{thaiDateLabel(r.trialDate)}{r.trialCount > 1 && <span className="text-gray-500"> (มา {r.trialCount} ครั้ง)</span>}</div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-gray-500">{r.daysAgo} วันก่อน</span>
              <Pill tone={u.tone}>{u.label}</Pill>
            </div>
          </div>
        )
      },
    },
    {
      key: 'parent', label: 'ผู้ปกครอง', alwaysVisible: true, defaultWidth: 190, sortValue: (r) => r.parentName,
      render: (r) => (
        <>
          <div className="font-medium">{r.parentName}</div>
          <a href={`tel:${r.parentPhone}`} className="num inline-flex items-center gap-1 text-blue-600 hover:underline">
            <Phone className="h-4 w-4 shrink-0" />{r.parentPhone}
          </a>
          {r.existingCustomer && <Pill tone="indigo" className="ml-2">ลูกค้าเก่า</Pill>}
        </>
      ),
    },
    {
      key: 'student', label: 'นักเรียน', defaultWidth: 130, sortValue: (r) => r.studentName,
      render: (r) => {
        const interest = r.interestedLevel ? INTEREST[r.interestedLevel] : null
        return (
          <>
            <div>{r.studentName}</div>
            {interest && <Pill tone={interest.tone} className="mt-1">{interest.label}</Pill>}
          </>
        )
      },
    },
    {
      key: 'subject', label: 'วิชา · ครู', defaultWidth: 170, sortValue: (r) => r.subject,
      render: (r) => (
        <>
          <SubjectBadge name={r.subject} color={r.subjectColor} wrap />
          <div className="mt-1 text-gray-500">ครู{r.teacher || ' -'}</div>
        </>
      ),
    },
    ...(showBranch
      ? [{ key: 'branch', label: 'สาขา', defaultWidth: 120, sortValue: (r: TrialFollowup) => r.branchName, render: (r: TrialFollowup) => <span className="whitespace-nowrap">{r.branchName}</span> }]
      : []),
    {
      key: 'note', label: 'บันทึก', defaultWidth: 230, sortable: false,
      render: (r) => (
        <div className="text-gray-600">
          {r.feedback && <div className="line-clamp-2">ครู: {r.feedback}</div>}
          {realContactNote(r.contactNote) && <div className="line-clamp-2">{realContactNote(r.contactNote)}</div>}
          {!r.feedback && !realContactNote(r.contactNote) && <span className="text-gray-400">—</span>}
        </div>
      ),
    },
    {
      key: 'followup', label: 'สถานะ', defaultWidth: 140,
      sortValue: (r) => (r.followup ? r.followup.status : null),
      render: (r) => (
        <div className="whitespace-nowrap">
          {r.followup ? (
            <>
              <Pill tone={r.followup.status === 'contacted' ? 'green' : 'amber'}>
                {r.followup.status === 'contacted' ? 'ติดต่อแล้ว' : 'ติดต่อไม่ได้'}
              </Pill>
              {r.followup.reason && <div className="mt-1">{r.followup.reason}</div>}
            </>
          ) : (
            <Pill tone="red">ยังไม่ติดต่อ</Pill>
          )}
        </div>
      ),
    },
    {
      key: 'actions', label: 'จัดการ', align: 'right', alwaysVisible: true, stopPropagation: true, sortable: false, defaultWidth: 136,
      render: (r) => (
        <RowActions>
          <RowAction icon={Phone} label="โทร" tone="success" href={`tel:${r.parentPhone}`} />
          <ContactLogButton
            booking={{ id: r.bookingId, contactNote: r.contactNote }}
            count={contactSummary[r.bookingId]?.count || 0}
            onAdded={reloadContactSummary}
          />
          <RowAction kind="view" label="ดูการจอง" href={`/trial/${r.bookingId}`} />
        </RowActions>
      ),
    },
  ]

  const emptyMessage = q ? 'ไม่พบรายชื่อที่ค้นหา' : 'ไม่มีรายชื่อที่ต้องโทรตาม'
  const emptyDescription = q ? undefined : 'ทุกคนที่มาทดลองเรียนในช่วงนี้สมัครคอร์สแล้ว'

  if (isPhone) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <FormSelect value={days} onValueChange={onDaysChange} options={FOLLOWUP_DAY_OPTIONS} className="min-w-0 flex-1" />
          <InfoTip text={'มาทดลองเรียนแล้ว แต่ครอบครัวยังไม่ได้สมัครคอร์สใดเลยหลังวันทดลอง (ดูจากเบอร์โทร)\nถ้าสมัครแล้ว รายชื่อจะหายไปเอง'} />
          <Link href="/followups#trial" className="tone-btn m-pressable" data-tone="red">บันทึกผลโทร</Link>
        </div>
        {loading ? <div className="soft-card py-4"><SkeletonRows count={4} /></div>
          : list.length === 0 ? <EmptyState icon={PhoneCall} title={emptyMessage} description={emptyDescription} />
          : (
            <FollowupCards
              key={`${days}|${q}`}
              rows={list}
              showBranch={showBranch}
              log={(r) => (
                <ContactLogButton
                  sheet
                  booking={{ id: r.bookingId, contactNote: r.contactNote }}
                  count={contactSummary[r.bookingId]?.count || 0}
                  onAdded={reloadContactSummary}
                />
              )}
            />
          )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <FormSelect value={days} onValueChange={onDaysChange} options={FOLLOWUP_DAY_OPTIONS} className="w-[200px]" />
        <p className="text-gray-600">
          มาทดลองเรียนแล้ว แต่ครอบครัวยังไม่ได้สมัครคอร์สใดเลยหลังวันทดลอง (ดูจากเบอร์โทร) · ถ้าสมัครแล้ว รายชื่อจะหายไปเอง ·{' '}
          <Link href="/followups#trial" className="text-blue-600 hover:underline">บันทึกการติดต่อที่หน้าติดตามลูกค้า</Link>
        </p>
      </div>

      <DataTable
        storageKey="trial-followups-v2"
        columns={columns}
        data={list}
        getRowId={(r) => r.sessionId}
        loading={loading}
        emptyIcon={PhoneCall}
        emptyMessage={emptyMessage}
        emptyDescription={emptyDescription}
      />
    </div>
  )
}

/** Phone app shell: the same rows as cards */
function FollowupCards({ rows, showBranch, log }: {
  rows: TrialFollowup[]
  showBranch: boolean
  log: (row: TrialFollowup) => React.ReactNode
}) {
  const { shown, more } = useShowMore(rows)
  return (
    <>
      {shown.map((r) => {
        const u = urgency(r.daysAgo)
        const interest = r.interestedLevel ? INTEREST[r.interestedLevel] : null
        const note = realContactNote(r.contactNote)
        return (
          <article key={r.sessionId} className="soft-card trial-card">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate text-lg font-semibold">{r.studentName}</span>
                <Pill tone={u.tone} size="sm">{u.label}</Pill>
              </div>
              <div className="flex flex-wrap gap-x-2 text-muted-foreground">
                <span className="max-w-full truncate">ผู้ปกครอง {r.parentName}</span>
                <span className="num">{r.parentPhone}</span>
              </div>
              <div className="text-muted-foreground">
                ทดลอง {thaiDateLabel(r.trialDate)} ({r.daysAgo} วันก่อน){r.trialCount > 1 && ` · มา ${r.trialCount} ครั้ง`}{r.teacher && ` · ครู${r.teacher}`}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <SubjectBadge name={r.subject} color={r.subjectColor} size="sm" />
              {interest && <Pill tone={interest.tone} size="sm">{interest.label}</Pill>}
              {r.existingCustomer && <Pill tone="indigo" size="sm">ลูกค้าเก่า</Pill>}
              <Pill tone={!r.followup ? 'red' : r.followup.status === 'contacted' ? 'green' : 'amber'} size="sm">
                {!r.followup ? 'ยังไม่ติดต่อ' : r.followup.status === 'contacted' ? 'ติดต่อแล้ว' : 'ติดต่อไม่ได้'}
              </Pill>
              {showBranch && <BranchBadge branchId={r.branchId} name={r.branchName} size="sm" />}
            </div>
            {(r.feedback || note || r.followup?.reason) && (
              <div className="space-y-1 break-words">
                {r.followup?.reason && <p>ผลโทร: {r.followup.reason}</p>}
                {r.feedback && <p className="line-clamp-2">ครู: {r.feedback}</p>}
                {note && <p className="line-clamp-2">{note}</p>}
              </div>
            )}
            <div className="trial-card-actions">
              <a href={`tel:${r.parentPhone}`} className="tone-btn trial-act m-pressable" data-tone="green"><Phone />โทร</a>
              <Link href={`/trial/${r.bookingId}`} className="tone-btn trial-act m-pressable" data-tone="slate"><Eye />ดูการจอง</Link>
              {log(r)}
            </div>
          </article>
        )
      })}
      {more}
    </>
  )
}
