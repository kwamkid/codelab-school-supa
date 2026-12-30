'use client'

// components/classes/class-detail-phone.tsx — /classes/[id] on phones (app shell): seats + progress, money + next
// session, students, sessions. Data, flags and dialogs stay in the page; desktop shows panels and DataTables.

import { useState } from 'react'
import Link from 'next/link'
import { ChevronRight, History, PauseCircle, PlayCircle, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { ParentInfo, StudentInfo } from '@/components/ui/person-info'
import { Pill } from '@/components/ui/pill'
import { RowActionMenu } from '@/components/ui/row-actions'
import { SkeletonRows } from '@/components/ui/skeleton'
import { formatCurrency, formatDate, formatDateWithDay, getDayName } from '@/lib/utils'
import type { Class, ClassSchedule, Student } from '@/types/models'

export type ClassDetailStudent = Student & {
  enrollmentId: string
  enrollmentStatus: 'active' | 'completed' | 'dropped' | 'transferred' | 'paused'
  parentName: string
  parentPhone: string
  paymentStatus: 'pending' | 'partial' | 'paid'
  paidAmount: number
}

/** sessions shown before "ดูครบทุกครั้ง" */
const WINDOW = 6

export function ClassDetailPhone({
  cls, teacherName, roomName, time, done, total, students, loadingStudents, paidCount, unpaidCount, collected,
  sessions, flags, today, next, resumingId, onPause, onResume, onCheck, onHistory, onUndoShift,
}: {
  cls: Class
  teacherName: string
  roomName: string
  time: string
  done: number
  total: number
  students: ClassDetailStudent[]
  loadingStudents: boolean
  paidCount: number
  unpaidCount: number
  collected: number
  /** oldest first */
  sessions: ClassSchedule[]
  flags: (s: ClassSchedule) => { isToday: boolean; isNextUp: boolean; needsCheck: boolean }
  today?: ClassSchedule
  next?: ClassSchedule
  resumingId: string | null
  onPause: (enrollmentId: string, name: string) => void
  onResume: (enrollmentId: string, name: string) => void
  onCheck: (scheduleId: string) => void
  /** omitted = no rescheduled session */
  onHistory?: () => void
  /** omitted = nothing to undo */
  onUndoShift?: () => void
}) {
  const [allSessions, setAllSessions] = useState(false)
  const full = cls.enrolledCount >= cls.maxStudents
  const seats = cls.maxStudents > 0 ? cls.enrolledCount / cls.maxStudents : 0
  const upcoming = today ?? next

  // start the short list at the first session that still needs something, one finished session above it
  const anchor = sessions.findIndex((s) => flags(s).needsCheck || s.id === upcoming?.id)
  const start = Math.max(0, Math.min(anchor < 0 ? sessions.length : anchor - 1, sessions.length - WINDOW))
  const shown = allSessions ? sessions : sessions.slice(start, start + WINDOW)

  return (
    <div className="space-y-4">
      <div className="soft-card class-hero">
        <div>
          <p className="text-lg font-bold leading-snug">
            {cls.daysOfWeek.map((d) => getDayName(d)).join(', ')} <span className="num whitespace-nowrap">{time}</span>
          </p>
          <p className="text-muted-foreground">ครู{teacherName.replace(/^ครู\s*/, '')} · {roomName}</p>
          <p className="text-muted-foreground">{formatDate(cls.startDate, 'short')} - {formatDate(cls.endDate, 'short')}</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="class-meter" data-tone={full ? 'red' : seats >= 0.8 ? 'yellow' : 'green'}>
            <div className="class-meter-label">
              <span className="num font-semibold">{cls.enrolledCount}/{cls.maxStudents} คน</span>
              <span className="tone-ink num font-semibold">{full ? 'เต็ม' : `ว่าง ${cls.maxStudents - cls.enrolledCount}`}</span>
            </div>
            <Meter part={cls.enrolledCount} of={cls.maxStudents} />
          </div>
          <div className="class-meter" data-tone="blue">
            <div className="class-meter-label">
              <span className="num font-semibold">เรียนแล้ว {done}/{total}</span>
            </div>
            <Meter part={done} of={total} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="soft-card class-tile">
          <p className="text-sm text-muted-foreground">{today ? 'คาบวันนี้' : 'คาบถัดไป'}</p>
          <p className="font-semibold">{today ? 'วันนี้' : next ? formatDate(next.sessionDate, 'short') : 'ไม่มี'}</p>
          {upcoming && <p className="num text-sm text-muted-foreground">ครั้งที่ {upcoming.sessionNumber}</p>}
        </div>
        <div className="soft-card class-tile" data-tone={unpaidCount > 0 ? 'red' : 'green'}>
          <p className="text-sm text-muted-foreground">การชำระเงิน</p>
          {loadingStudents && students.length === 0 ? <p className="text-muted-foreground">กำลังโหลด...</p> : (
            <>
              <p className="tone-ink num font-semibold">{unpaidCount > 0 ? `ค้างชำระ ${unpaidCount} คน` : `ชำระแล้ว ${paidCount} คน`}</p>
              <p className="num text-sm text-muted-foreground">เก็บแล้ว {formatCurrency(collected)}</p>
            </>
          )}
        </div>
      </div>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">นักเรียน <span className="num font-normal text-muted-foreground">({students.length})</span></h2>
          <Link href={`/enrollments/by-class/${cls.id}`} className="-mr-1 inline-flex min-h-11 items-center gap-1 px-1 font-medium text-primary">
            จัดการนักเรียน<ChevronRight className="size-5" />
          </Link>
        </div>
        {loadingStudents && students.length === 0 ? (
          <div className="soft-card py-4"><SkeletonRows count={3} /></div>
        ) : students.length === 0 ? (
          <p className="soft-card soft-card-note">ยังไม่มีนักเรียนลงทะเบียน</p>
        ) : (
          <div className="soft-card">
            {students.map((s) => (
              <StudentRow key={s.enrollmentId} student={s} busy={resumingId === s.enrollmentId} onPause={onPause} onResume={onResume} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2.5">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">คาบเรียน <span className="num font-normal text-muted-foreground">({sessions.length})</span></h2>
          {onHistory && (
            <button type="button" onClick={onHistory} className="-mr-1 inline-flex min-h-11 items-center gap-1.5 px-1 font-medium text-primary">
              <History className="size-5" />ประวัติเลื่อน
            </button>
          )}
        </div>
        {onUndoShift && cls.lastShiftDate && (
          <div className="enroll-note flex-col" data-tone="yellow">
            <p>มีการลายกคลาส (คาบวันที่ {formatDate(cls.lastShiftDate, 'short')} ถูกเลื่อนออกไป)</p>
            <Button variant="outline" className="w-full" onClick={onUndoShift}><Undo2 className="h-4 w-4" />ยกเลิกการเลื่อน</Button>
          </div>
        )}
        {sessions.length === 0 ? (
          <p className="soft-card soft-card-note">ยังไม่มีตารางเรียน</p>
        ) : (
          <div className="soft-card">
            {shown.map((s) => <SessionRow key={s.id} session={s} {...flags(s)} onCheck={onCheck} />)}
          </div>
        )}
        {sessions.length > WINDOW && (
          <Button variant="outline" className="w-full" onClick={() => setAllSessions((v) => !v)}>
            {allSessions ? 'ย่อรายการคาบ' : `ดูครบทั้ง ${sessions.length} ครั้ง`}
          </Button>
        )}
      </section>
    </div>
  )
}

function Meter({ part, of }: { part: number; of: number }) {
  const pct = of > 0 ? Math.max(0, Math.min(100, Math.round((part / of) * 100))) : 0
  return <div className="class-meter-bar"><span style={{ width: `${pct}%` }} /></div>
}

function StudentRow({ student: s, busy, onPause, onResume }: {
  student: ClassDetailStudent
  busy: boolean
  onPause: (enrollmentId: string, name: string) => void
  onResume: (enrollmentId: string, name: string) => void
}) {
  const name = s.nickname || s.name
  return (
    <div className="soft-row items-start">
      <div className="min-w-0 flex-1 space-y-1.5">
        <StudentInfo
          student={{ name: s.name, nickname: s.nickname, birthdate: s.birthdate, schoolName: s.schoolName, gradeLevel: s.gradeLevel, imageUrl: s.profileImage }}
          show={['nickname', 'age', 'school']}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {s.enrollmentStatus === 'paused' && <Pill tone="amber" size="sm">พักเรียน</Pill>}
          {s.paymentStatus === 'paid' ? <Pill tone="green" size="sm">ชำระแล้ว</Pill>
            : s.paymentStatus === 'partial' ? <Pill tone="amber" size="sm">ชำระบางส่วน ({formatCurrency(s.paidAmount)})</Pill>
              : <Pill tone="red" size="sm">ยังไม่ชำระ</Pill>}
        </div>
        <ParentInfo name={s.parentName} phone={s.parentPhone} href={s.parentId ? `/parents/${s.parentId}` : undefined} avatar={false} />
      </div>
      <RowActionMenu label={`จัดการ ${name}`}>
        <DropdownMenuContent align="end">
          {s.enrollmentStatus === 'paused' ? (
            <DropdownMenuItem disabled={busy} onSelect={() => onResume(s.enrollmentId, name)} className="min-h-11 text-base">
              <PlayCircle />กลับมาเรียน
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={busy} onSelect={() => onPause(s.enrollmentId, name)} className="min-h-11 text-base">
              <PauseCircle />พักเรียนชั่วคราว
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </RowActionMenu>
    </div>
  )
}

function SessionRow({ session: s, isToday, isNextUp, needsCheck, onCheck }: {
  session: ClassSchedule; isToday: boolean; isNextUp: boolean; needsCheck: boolean; onCheck: (id: string) => void
}) {
  return (
    <div className="soft-row min-h-16">
      <div className="min-w-0 flex-1">
        <p className={isToday || isNextUp ? 'font-bold' : 'font-medium'}>
          <span className="num">ครั้งที่ {s.sessionNumber}</span>{isToday && ' · วันนี้'}
        </p>
        <p className="text-muted-foreground">{formatDateWithDay(s.sessionDate)}</p>
        {s.originalDate && <p className="text-sm text-muted-foreground">เลื่อนจาก {formatDate(s.originalDate, 'short')}</p>}
      </div>
      {needsCheck ? (
        <button type="button" onClick={() => onCheck(s.id)} className="tone-btn m-pressable" data-tone={isToday ? 'blue' : 'red'}>เช็คชื่อ</button>
      ) : s.status === 'completed' ? <Pill tone="green" size="sm">เรียนแล้ว</Pill>
        : s.status === 'cancelled' ? <Pill tone="red" size="sm">ยกเลิก</Pill>
          : s.status === 'rescheduled' ? <Pill tone="orange" size="sm">เลื่อน</Pill>
            : <Pill tone={isNextUp ? 'indigo' : 'gray'} size="sm">{isNextUp ? 'คาบถัดไป' : 'รอเรียน'}</Pill>}
    </div>
  )
}
