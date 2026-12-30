'use client'

// components/enrollments/list/enrollment-phone-view.tsx — /enrollments on phones (app shell):
// search + filter sheet, payment chips, one card per enrollment. State, data and actions stay in the page;
// desktop shows the DataTable.

import { useState } from 'react'
import Link from 'next/link'
import { Ban, Pencil, Printer, SlidersHorizontal, Trash2, UserRound } from 'lucide-react'
import { PermissionGuard } from '@/components/auth/permission-guard'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Field } from '@/components/ui/form-layout'
import { FormSelect } from '@/components/ui/form-select'
import { StudentInfo, type StudentInfoData } from '@/components/ui/person-info'
import { Pill, type PillTone } from '@/components/ui/pill'
import { RowActionMenu } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { Skeleton, SkeletonRows } from '@/components/ui/skeleton'
import SubjectSearchSelect from '@/components/ui/subject-search-select'
import { formatCurrency, formatDate, formatDateCompact, getShortDayName } from '@/lib/utils'
import type { Class, Enrollment, Subject } from '@/types/models'

const PAYMENT_TONE: Record<Enrollment['payment']['status'], PillTone> = { pending: 'amber', partial: 'orange', paid: 'green' }
const STATUS_TONE: Record<Enrollment['status'], PillTone> = { active: 'green', completed: 'gray', dropped: 'red', transferred: 'blue', paused: 'amber' }

type DateRange = { from: string; to: string }

export interface EnrollmentFilters { search: string; status: string; subject: string; dateRange?: DateRange }

export interface EnrollmentCardInfo {
  student?: StudentInfoData & { parentId?: string; parentName?: string }
  cls?: Class
  subjectName?: string
  branchName: string
  upcoming: boolean
}

export function EnrollmentPhoneView({
  rows, total, loading, loadingMore, onMore, loadingStudents, loadingClasses, info, showBranch,
  chips, activeChip, onChip, summary, filters, onFilters, subjects, statusLabels, paymentLabels,
  emptyText, deletingId, onPrint, onCancel, onDelete,
}: {
  rows: Enrollment[]
  /** every match, not only the rows shown */
  total: number
  loading: boolean
  loadingMore: boolean
  onMore: () => void
  loadingStudents: boolean
  loadingClasses: boolean
  info: (enrollment: Enrollment) => EnrollmentCardInfo
  showBranch: boolean
  chips: { value: string; label: string; count: number }[]
  activeChip: string
  onChip: (value: string) => void
  /** money totals of the active chip */
  summary: { label: string; amount: number }[]
  filters: EnrollmentFilters
  onFilters: (patch: Partial<EnrollmentFilters>) => void
  subjects: Subject[]
  statusLabels: Partial<Record<Enrollment['status'], string>>
  paymentLabels: Record<Enrollment['payment']['status'], string>
  emptyText: string
  deletingId: string | null
  onPrint: () => void
  onCancel: (enrollment: Enrollment) => void
  onDelete: (id: string) => void
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  // what the chips do not show already
  const hiddenFilters = [filters.dateRange, filters.subject, filters.status !== 'all' && filters.status !== 'dropped'].filter(Boolean).length

  return (
    <div className="space-y-3 pb-16">
      <div className="flex items-center gap-2">
        <SearchInput
          value={filters.search}
          onChange={(search) => onFilters({ search })}
          placeholder="ค้นหานักเรียน ผู้ปกครอง คลาส"
          className="app-search min-w-0 flex-1"
        />
        <button type="button" onClick={() => setSheetOpen(true)} className="class-filter-btn m-pressable"
          aria-label={hiddenFilters ? `ตัวกรอง ใช้อยู่ ${hiddenFilters} อย่าง` : 'ตัวกรอง'}>
          <SlidersHorizontal />
          {hiddenFilters > 0 && <span className="class-filter-count num">{hiddenFilters}</span>}
        </button>
      </div>

      <div className="app-chips" role="group" aria-label="สถานะชำระเงิน">
        {chips.map((c) => (
          <button key={c.value} type="button" aria-pressed={c.value === activeChip} onClick={() => onChip(c.value)} className="app-chip m-pressable">
            {c.label} {!loading && <span className="num opacity-80">{c.count}</span>}
          </button>
        ))}
      </div>

      {summary.length > 0 && (
        <p className="flex flex-wrap gap-x-4 text-muted-foreground">
          {summary.map((s) => (
            <span key={s.label}>{s.label} <span className="num font-semibold text-foreground">{formatCurrency(s.amount)}</span></span>
          ))}
        </p>
      )}

      {loading ? (
        <div className="soft-card py-4"><SkeletonRows count={5} /></div>
      ) : rows.length === 0 ? (
        <p className="soft-card soft-card-note">{emptyText}</p>
      ) : (
        rows.map((e) => (
          <EnrollmentCard
            key={e.id}
            enrollment={e}
            info={info(e)}
            loadingStudents={loadingStudents}
            loadingClasses={loadingClasses}
            showBranch={showBranch}
            statusLabels={statusLabels}
            paymentLabels={paymentLabels}
            deleting={deletingId === e.id}
            onPrint={onPrint}
            onCancel={onCancel}
            onDelete={onDelete}
          />
        ))
      )}

      {!loading && total > rows.length && (
        <Button variant="secondary" className="w-full" disabled={loadingMore} onClick={onMore}>
          {loadingMore ? 'กำลังโหลด...' : `ดูเพิ่ม (เหลืออีก ${total - rows.length})`}
        </Button>
      )}

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>ตัวกรอง</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="วันที่ลงทะเบียน">
              <DateRangePicker value={filters.dateRange} onChange={(dateRange) => onFilters({ dateRange })} placeholder="ทุกวัน" />
            </Field>
            <Field label="วิชา">
              <SubjectSearchSelect subjects={subjects} value={filters.subject} onValueChange={(subject) => onFilters({ subject })} allLabel="ทุกวิชา" />
            </Field>
            <Field label="สถานะการเรียน">
              <FormSelect
                value={filters.status}
                onValueChange={(status) => onFilters({ status })}
                options={[{ value: 'all', label: 'ทุกสถานะ' }, ...Object.entries(statusLabels).map(([value, label]) => ({ value, label }))]}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => onFilters({ dateRange: undefined, subject: '', status: 'all' })}>ล้างตัวกรอง</Button>
              <Button onClick={() => setSheetOpen(false)}>{loading ? 'ดูรายการ' : `ดู ${total} รายการ`}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function EnrollmentCard({
  enrollment: e, info, loadingStudents, loadingClasses, showBranch, statusLabels, paymentLabels, deleting, onPrint, onCancel, onDelete,
}: {
  enrollment: Enrollment
  info: EnrollmentCardInfo
  loadingStudents: boolean
  loadingClasses: boolean
  showBranch: boolean
  statusLabels: Partial<Record<Enrollment['status'], string>>
  paymentLabels: Record<Enrollment['payment']['status'], string>
  deleting: boolean
  onPrint: () => void
  onCancel: (enrollment: Enrollment) => void
  onDelete: (id: string) => void
}) {
  const confirm = useConfirm()
  const { student, cls } = info
  const dropped = e.status === 'dropped'
  // a cancelled enrollment keeps its old payment status: never show it as money owed
  const owes = !dropped && e.payment.status !== 'paid'
  const unpaid = Math.max(0, e.pricing.finalPrice - e.payment.paidAmount)

  const askDelete = async () => {
    const ok = await confirm({
      title: 'ยืนยันการลบ',
      description: `คุณแน่ใจหรือไม่ที่จะลบการลงทะเบียนของ ${student?.nickname ?? ''}? การกระทำนี้ไม่สามารถย้อนกลับได้`,
      confirmText: 'ลบ',
      destructive: true,
    })
    if (ok) onDelete(e.id)
  }

  return (
    <article className="soft-card class-card">
      <Link href={`/enrollments/${e.id}`} className="class-card-main m-pressable">
        <span className="class-card-tags">
          {!dropped && <Pill tone={PAYMENT_TONE[e.payment.status]} size="sm">{paymentLabels[e.payment.status]}</Pill>}
          <Pill tone={info.upcoming ? 'amber' : STATUS_TONE[e.status]} size="sm">{info.upcoming ? 'รอเริ่มเรียน' : statusLabels[e.status] ?? 'พักเรียน'}</Pill>
          {showBranch && <BranchBadge branchId={e.branchId} name={info.branchName} size="sm" />}
        </span>

        {student ? (
          <StudentInfo student={student} size="lg" className="trial-card-kid" />
        ) : loadingStudents ? (
          <Skeleton className="h-10 w-48" />
        ) : (
          <span className="text-muted-foreground">ไม่พบข้อมูลนักเรียน</span>
        )}

        {cls ? (
          <span className="block min-w-0">
            <span className="block truncate font-semibold">{info.subjectName || cls.name}</span>
            <span className="block truncate text-muted-foreground">
              {cls.daysOfWeek.map((d) => getShortDayName(d)).join(' ')}{' '}
              <span className="num">{cls.startTime?.substring(0, 5)}-{cls.endTime?.substring(0, 5)}</span>
              {' · '}{formatDateCompact(cls.startDate)} - {formatDateCompact(cls.endDate)}
            </span>
            {info.subjectName && <span className="block truncate text-sm text-muted-foreground">{cls.name}</span>}
          </span>
        ) : loadingClasses ? (
          <Skeleton className="h-10 w-full" />
        ) : (
          <span className="text-muted-foreground">ไม่พบข้อมูลคลาส</span>
        )}

        <span className="flex min-w-0 items-baseline justify-between gap-3 text-sm text-muted-foreground">
          <span className="min-w-0 truncate">{student?.parentName && `ผู้ปกครอง ${student.parentName}`}</span>
          <span className="shrink-0">ลงทะเบียน {formatDate(e.enrolledAt)}</span>
        </span>
      </Link>

      <div className="enroll-money">
        <div className="min-w-0 flex-1">
          {owes ? (
            <p className="enroll-unpaid" data-tone="red">ค้าง <span className="num">{formatCurrency(unpaid)}</span></p>
          ) : (
            <p className="font-semibold">ค่าเรียน <span className="num">{formatCurrency(e.pricing.finalPrice)}</span></p>
          )}
          {(owes || e.pricing.discount > 0) && (
            <p className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
              {!dropped && e.payment.status === 'partial' && <span>จ่าย <span className="num">{formatCurrency(e.payment.paidAmount)}</span></span>}
              {owes && <span>ค่าเรียน <span className="num">{formatCurrency(e.pricing.finalPrice)}</span></span>}
              {e.pricing.discount > 0 && <span>ส่วนลด <span className="num">{formatCurrency(e.pricing.discount)}</span></span>}
            </p>
          )}
        </div>
        {owes && (
          <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
            <Link href={`/enrollments/${e.id}`} className="tone-btn m-pressable" data-tone="green">ชำระเพิ่ม</Link>
          </PermissionGuard>
        )}
      </div>

      <div className="class-card-corner">
        <RowActionMenu label="จัดการการลงทะเบียน">
          <DropdownMenuContent align="end">
            {e.payment.status === 'paid' && (
              <DropdownMenuItem onSelect={onPrint} className="min-h-11 text-base"><Printer />พิมพ์ใบเสร็จ</DropdownMenuItem>
            )}
            {student?.parentId && (
              <DropdownMenuItem asChild className="min-h-11 text-base">
                <Link href={`/parents/${student.parentId}`}><UserRound />ดูผู้ปกครอง</Link>
              </DropdownMenuItem>
            )}
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              {!dropped && (
                <DropdownMenuItem asChild className="min-h-11 text-base">
                  <Link href={`/enrollments/${e.id}/edit`}><Pencil />แก้ไข</Link>
                </DropdownMenuItem>
              )}
              {e.status === 'active' && (
                <DropdownMenuItem onSelect={() => onCancel(e)} className="min-h-11 text-base"><Ban />ยกเลิกการลงทะเบียน</DropdownMenuItem>
              )}
              <DropdownMenuItem variant="destructive" disabled={deleting} onSelect={askDelete} className="min-h-11 text-base">
                <Trash2 />ลบ
              </DropdownMenuItem>
            </PermissionGuard>
          </DropdownMenuContent>
        </RowActionMenu>
      </div>
    </article>
  )
}
