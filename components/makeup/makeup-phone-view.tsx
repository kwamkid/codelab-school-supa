'use client'

// components/makeup/makeup-phone-view.tsx — /makeup on phones (app shell): search + filter sheet, status chips,
// one card per request with "โทร" and the next step. Filter state, data and actions stay in the page;
// desktop shows the DataTable.

import { useState } from 'react'
import Link from 'next/link'
import { Bot, CalendarCheck, CheckCircle, Eye, FlaskConical, Phone, Repeat, SlidersHorizontal, Trash2 } from 'lucide-react'
import { PermissionGuard } from '@/components/auth/permission-guard'
import { useShowMore } from '@/components/trial/trial-booking-cards'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/form-layout'
import { FormSelect } from '@/components/ui/form-select'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill, type PillTone } from '@/components/ui/pill'
import { RowActionMenu } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { bangkokParts, thaiDateLabel, thaiWeekdayDateLabel } from '@/lib/format'
import type { MakeupClassRow } from '@/lib/services/makeup'
import type { MakeupClass } from '@/types/models'

const STATUS: Record<MakeupClass['status'], { label: string; tone: PillTone }> = {
  pending: { label: 'รอจัดตาราง', tone: 'amber' },
  scheduled: { label: 'นัดแล้ว', tone: 'blue' },
  completed: { label: 'เรียนแล้ว', tone: 'green' },
  cancelled: { label: 'ยกเลิก', tone: 'red' },
}

const ymdOf = (d: Date | string) => bangkokParts(new Date(d).toISOString()).date
const clock = (t?: string) => t?.substring(0, 5)

/** One chip = a status; `overdue` = appointments whose day has passed without a result. */
export interface MakeupChip { status: string; overdue?: boolean; label: string; count: number }

interface CardHandlers {
  isOverdue: (makeup: MakeupClass) => boolean
  isAuto: (makeup: MakeupClass) => boolean
  onSchedule: (makeup: MakeupClass) => void
  onAttendance: (makeup: MakeupClass) => void
  onDelete: (makeup: MakeupClass) => void
}

export function MakeupPhoneView({
  rows, chips, status, overdue, onStatus, type, typeOptions, onType, search, onSearch, showBranch, emptyText, ...handlers
}: CardHandlers & {
  rows: MakeupClassRow[]
  chips: MakeupChip[]
  status: string
  overdue: boolean
  onStatus: (status: string, overdue: boolean) => void
  type: string
  typeOptions: { value: string; label: string }[]
  onType: (type: string) => void
  search: string
  onSearch: (search: string) => void
  showBranch: boolean
  emptyText: string
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const filtered = type !== 'all'

  return (
    <div className="space-y-3 pb-16">
      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={onSearch} placeholder="ค้นหานักเรียน คลาส วิชา" className="app-search min-w-0 flex-1" />
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="class-filter-btn m-pressable"
          aria-label={filtered ? 'ตัวกรอง ใช้อยู่ 1 อย่าง' : 'ตัวกรอง'}
        >
          <SlidersHorizontal />
          {filtered && <span className="class-filter-count num">1</span>}
        </button>
      </div>

      <div className="app-chips" role="group" aria-label="กรองตามสถานะ">
        {chips.map((c) => (
          <button
            key={`${c.status}-${!!c.overdue}`}
            type="button"
            aria-pressed={status === c.status && overdue === !!c.overdue}
            onClick={() => onStatus(c.status, !!c.overdue)}
            className="app-chip m-pressable"
          >
            {c.label} <span className="num">{c.count}</span>
          </button>
        ))}
      </div>

      {/* remount = back to the first cards when the filter changes */}
      <MakeupCards
        key={`${status}|${overdue}|${type}|${search}`}
        rows={rows}
        showStatus={status === 'all' || status === 'test'}
        showBranch={showBranch}
        emptyText={emptyText}
        {...handlers}
      />

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>ตัวกรอง</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="ที่มา">
              <FormSelect value={type} onValueChange={onType} options={typeOptions} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => onType('all')}>ล้างตัวกรอง</Button>
              <Button onClick={() => setSheetOpen(false)}>ดู {rows.length} รายการ</Button>
            </div>
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <div className="border-t pt-4">
                <Button variant="ghost" className="w-full" asChild>
                  <Link href="/makeup/test"><FlaskConical className="size-5" />ทดลองกรอกฟอร์ม</Link>
                </Button>
              </div>
            </PermissionGuard>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MakeupCards({ rows, showStatus, showBranch, emptyText, ...handlers }: CardHandlers & {
  rows: MakeupClassRow[]; showStatus: boolean; showBranch: boolean; emptyText: string
}) {
  const { shown, more } = useShowMore(rows)
  if (!rows.length) return <EmptyState icon={Repeat} title={emptyText} />
  return (
    <>
      {shown.map((makeup) => (
        <MakeupCard key={makeup.id} makeup={makeup} showStatus={showStatus} showBranch={showBranch} {...handlers} />
      ))}
      {more}
    </>
  )
}

function MakeupCard({ makeup, showStatus, showBranch, isOverdue, isAuto, onSchedule, onAttendance, onDelete }: CardHandlers & {
  makeup: MakeupClassRow; showStatus: boolean; showBranch: boolean
}) {
  const auto = isAuto(makeup)
  const overdue = isOverdue(makeup)
  const open = makeup.status === 'pending' || makeup.status === 'scheduled'
  const detail = `/makeup/${makeup.id}/edit`
  const appt = makeup.makeupSchedule
  const missed = [
    makeup.originalSessionNumber && `ครั้งที่ ${makeup.originalSessionNumber}`,
    makeup.originalSessionDate && thaiDateLabel(ymdOf(makeup.originalSessionDate)),
  ].filter(Boolean).join(' · ')

  return (
    <article className="soft-card trial-card">
      <div className="flex items-start gap-2">
        <Link href={detail} className="trial-card-main m-pressable">
          <StudentInfo
            student={{ name: makeup.studentName, nickname: makeup.studentNickname, schoolName: makeup.studentSchoolName }}
            show={['nickname', 'school']}
            size="lg"
            nicknameFirst
            className="trial-card-kid"
          />
          {appt && (
            <span className="makeup-appt" data-tone={overdue ? 'red' : 'blue'}>
              <span className="block font-semibold">
                นัด {thaiWeekdayDateLabel(ymdOf(appt.date))} <span className="num whitespace-nowrap">{clock(appt.startTime)}-{clock(appt.endTime)}</span>
              </span>
              {(appt.teacherName || appt.roomName) && (
                <span className="block truncate">
                  {[appt.teacherName && `ครู${appt.teacherName.replace(/^ครู\s*/, '')}`, appt.roomName].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
          )}
          <span className="block min-w-0">
            {missed && <span className="block font-semibold">ขาด {missed}</span>}
            <span className="block truncate text-muted-foreground">
              {[makeup.subjectName, makeup.className].filter(Boolean).join(' · ')}
            </span>
          </span>
          {makeup.reason && (
            <span className="flex items-start gap-1.5">
              {(auto || makeup.reason.includes('ลาผ่านระบบ')) && <Bot className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-label="สร้างโดยระบบ" />}
              <span className="line-clamp-2 min-w-0 break-words">{makeup.reason}</span>
            </span>
          )}
          {makeup.requestedVia === 'liff' && makeup.requestedByName && (
            <span className="block truncate text-sm text-muted-foreground">
              แจ้งโดย {makeup.requestedByName}{makeup.requestedByRole === 'secondary' ? ' (ผู้ปกครองร่วม)' : ''}
            </span>
          )}
          {(makeup.parentName || makeup.parentPhone) && (
            <span className="flex flex-wrap gap-x-2 text-muted-foreground">
              {makeup.parentName && <span className="max-w-full truncate">ผู้ปกครอง {makeup.parentName}</span>}
              {makeup.parentPhone && <span className="num">{makeup.parentPhone}</span>}
            </span>
          )}
        </Link>
        <RowActionMenu label="จัดการ">
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild className="min-h-11 text-base">
              <Link href={detail}><Eye className="mr-2 size-5" />ดูรายละเอียด</Link>
            </DropdownMenuItem>
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              {makeup.status === 'scheduled' && (
                <DropdownMenuItem className="min-h-11 text-base" onSelect={() => onSchedule(makeup)}>
                  <CalendarCheck className="mr-2 size-5" />เปลี่ยนวันนัด
                </DropdownMenuItem>
              )}
              {open && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="min-h-11 text-base text-red-600 focus:text-red-600" onSelect={() => onDelete(makeup)}>
                    <Trash2 className="mr-2 size-5" />ลบ
                  </DropdownMenuItem>
                </>
              )}
            </PermissionGuard>
          </DropdownMenuContent>
        </RowActionMenu>
      </div>

      {(showStatus || overdue || auto || makeup.isTest || showBranch) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {showStatus && <Pill tone={STATUS[makeup.status].tone} size="sm">{STATUS[makeup.status].label}</Pill>}
          {overdue && <Pill tone="red" size="sm">เลยกำหนด</Pill>}
          {auto && <Pill tone="orange" size="sm">Auto</Pill>}
          {makeup.isTest && <Pill tone="amber" size="sm">ทดสอบ</Pill>}
          {showBranch && <BranchBadge branchId={makeup.branchId} name={makeup.branchName} size="sm" />}
        </div>
      )}

      {open && (
        <div className="trial-card-actions">
          {makeup.parentPhone && (
            <a href={`tel:${makeup.parentPhone}`} className="tone-btn trial-act m-pressable" data-tone="green"><Phone />โทร</a>
          )}
          {makeup.status === 'pending' ? (
            <button type="button" onClick={() => onSchedule(makeup)} className="tone-btn trial-act m-pressable" data-tone="violet">
              <CalendarCheck />นัดวันชดเชย
            </button>
          ) : (
            <button type="button" onClick={() => onAttendance(makeup)} className="tone-btn trial-act m-pressable" data-tone={overdue ? 'red' : 'blue'}>
              <CheckCircle />บันทึกเข้าเรียน
            </button>
          )}
        </div>
      )}
    </article>
  )
}
