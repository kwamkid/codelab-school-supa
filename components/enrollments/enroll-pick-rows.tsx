'use client'

// Phone rows of the enrolment wizard (components/shared/compact-enrollment-form.tsx, admin layout below lg):
// pick a student / pick a class. Desktop keeps its own compact rows. Styles: .enroll-pick* in globals.css.

import { AlertCircle, CheckCircle2, Circle } from 'lucide-react'
import { StudentInfo } from '@/components/ui/person-info'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { Pill } from '@/components/ui/pill'
import { formatCurrency, formatDateCompact, formatTime, getDayName } from '@/lib/utils'
import type { Class, Student, Subject, Teacher } from '@/types/models'

function PickMark({ selected }: { selected: boolean }) {
  return selected ? <CheckCircle2 className="enroll-pick-mark" /> : <Circle className="enroll-pick-mark" />
}

export function EnrollStudentRow({ student, selected, onPick }: { student: Student; selected: boolean; onPick: () => void }) {
  return (
    <button type="button" className="soft-row enroll-pick press-flat" aria-pressed={selected} onClick={onPick}>
      <StudentInfo
        className="flex-1"
        nicknameFirst
        student={{
          name: student.name, nickname: student.nickname, birthdate: student.birthdate,
          schoolName: student.schoolName, gradeLevel: student.gradeLevel, imageUrl: student.profileImage,
        }}
      />
      <PickMark selected={selected} />
    </button>
  )
}

export function EnrollClassRow({ cls, subject, teacher, selected, stats, onPick }: {
  cls: Class
  subject?: Subject
  teacher?: Teacher
  selected: boolean
  /** sessions already taught, known only for the selected class */
  stats?: { completedSessions: number; totalSessions: number } | null
  onPick: () => void
}) {
  const isFull = cls.maxStudents - cls.enrolledCount <= 0
  return (
    <button type="button" className="soft-row enroll-pick press-flat" aria-pressed={selected} disabled={isFull} onClick={onPick}>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 break-words font-semibold">{cls.name}</span>
          <span className="num shrink-0 font-semibold">{formatCurrency(cls.pricing?.totalPrice || 0)}</span>
        </span>
        {subject && <span className="block"><SubjectBadge name={subject.name} color={subject.color} size="sm" /></span>}
        <span className="block text-muted-foreground">
          {cls.daysOfWeek?.map((d: number) => getDayName(d)).join(', ')} {formatTime(cls.startTime)}-{formatTime(cls.endTime)}
          {teacher && ` · ${teacher.nickname || teacher.name}`}
        </span>
        <span className="block text-sm text-muted-foreground">
          {formatDateCompact(cls.startDate)} - {formatDateCompact(cls.endDate)} · {cls.totalSessions} ครั้ง
        </span>
        <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>นักเรียน {cls.enrolledCount}/{cls.maxStudents} คน</span>
          {isFull && <Pill tone="red">เต็ม</Pill>}
        </span>
        {selected && stats && (
          <span className="flex flex-wrap items-center gap-x-3 text-base">
            <span>เรียนไปแล้ว {stats.completedSessions}/{stats.totalSessions} ครั้ง</span>
            {stats.completedSessions > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">
                <AlertCircle className="size-4 shrink-0" />ต้องชดเชย {stats.completedSessions} ครั้ง
              </span>
            )}
          </span>
        )}
      </span>
      <PickMark selected={selected} />
    </button>
  )
}
