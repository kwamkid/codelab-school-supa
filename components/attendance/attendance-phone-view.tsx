'use client'

// components/attendance/attendance-phone-view.tsx — /attendance on phones (app shell): day, search + filter sheet,
// status chips, the day's classes as a time list. Filters and data stay in the page; desktop shows the DataTable.

import { useState } from 'react'
import { CircleAlert, CircleCheck, CircleX, SlidersHorizontal } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { DateRangePicker } from '@/components/ui/date-range-picker'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/form-layout'
import { Pill, type PillTone } from '@/components/ui/pill'
import { SearchInput } from '@/components/ui/search-input'
import { SkeletonRows } from '@/components/ui/skeleton'
import { SubjectBadge } from '@/components/ui/subject-badge'
import SubjectSearchSelect from '@/components/ui/subject-search-select'
import { TeacherSelect } from '@/components/ui/teacher-select'
import type { Class, ClassSchedule, Room, Subject, Teacher } from '@/types/models'

export interface AttendanceRow extends Class {
  subject?: Subject
  teacher?: Teacher
  actualTeacher?: Teacher
  branch?: { name: string }
  room?: Room
  todaySchedule?: ClassSchedule
}

export interface AttendanceState { label: string; icon: 'check' | 'alert' | 'cancel'; tone: PillTone }

type Chip = 'all' | 'todo' | 'done'

const ICON = { check: CircleCheck, alert: CircleAlert, cancel: CircleX }
/** pill tones that have another name in the data-tone set */
const TONE: Partial<Record<PillTone, string>> = { amber: 'yellow', gray: 'slate' }

const teacherLabel = (t?: Teacher) => (t ? `ครู${(t.nickname || t.name).replace(/^ครู\s*/, '')}` : undefined)

export function AttendancePhoneView({
  rows, loading, date, onDate, stateOf, onOpen, showBranch, search, onSearch,
  subjects, subject, onSubject, teachers, teacher, onTeacher, emptyText,
}: {
  /** after search and filters */
  rows: AttendanceRow[]
  loading: boolean
  /** YYYY-MM-DD */
  date: string
  onDate: (date?: string | null) => void
  stateOf: (schedule?: ClassSchedule) => AttendanceState
  onOpen: (row: AttendanceRow) => void
  showBranch: boolean
  search: string
  onSearch: (value: string) => void
  subjects: Subject[]
  subject: string
  onSubject: (id: string) => void
  teachers: Teacher[]
  teacher: string
  onTeacher: (id: string) => void
  emptyText: string
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [chip, setChip] = useState<Chip>('all')

  const isTodo = (row: AttendanceRow) => stateOf(row.todaySchedule).tone === 'red'
  const todo = rows.filter(isTodo)
  const done = rows.filter((r) => !isTodo(r) && r.todaySchedule?.status !== 'cancelled')
  const shown = chip === 'todo' ? todo : chip === 'done' ? done : rows
  const chips: { key: Chip; label: string; count: number }[] = [
    { key: 'all', label: 'ทั้งหมด', count: rows.length },
    { key: 'todo', label: 'ยังไม่เช็ค', count: todo.length },
    { key: 'done', label: 'เช็คแล้ว', count: done.length },
  ]
  const used = [subject, teacher].filter(Boolean).length

  return (
    <div className="space-y-3">
      <DateRangePicker mode="single" withStepper value={date} onChange={onDate} placeholder="เลือกวันที่" />

      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={onSearch} placeholder="ค้นหาคลาส รหัส ครู" className="app-search min-w-0 flex-1" />
        <button type="button" onClick={() => setSheetOpen(true)} className="class-filter-btn m-pressable"
          aria-label={used ? `ตัวกรอง ใช้อยู่ ${used} อย่าง` : 'ตัวกรอง'}>
          <SlidersHorizontal />
          {used > 0 && <span className="class-filter-count num">{used}</span>}
        </button>
      </div>

      <div className="app-chips" role="group" aria-label="สถานะการเช็คชื่อ">
        {chips.map((c) => (
          <button key={c.key} type="button" aria-pressed={c.key === chip} onClick={() => setChip(c.key)} className="app-chip m-pressable">
            {c.label} {!loading && <span className="num opacity-80">{c.count}</span>}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="soft-card py-4"><SkeletonRows count={5} /></div>
      ) : shown.length === 0 ? (
        <p className="soft-card soft-card-note">
          {rows.length === 0 ? emptyText : chip === 'todo' ? 'เช็คชื่อครบทุกคลาสแล้ว' : 'ยังไม่มีคลาสที่เช็คชื่อแล้ว'}
        </p>
      ) : (
        <div className="soft-card">
          {shown.map((row) => (
            <Row key={row.id} row={row} state={stateOf(row.todaySchedule)} showBranch={showBranch} onOpen={() => onOpen(row)} />
          ))}
        </div>
      )}

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>ตัวกรอง</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="วิชา">
              <SubjectSearchSelect subjects={subjects} value={subject} onValueChange={onSubject} allLabel="ทุกวิชา" placeholder="ทุกวิชา" />
            </Field>
            <Field label="ครู">
              <TeacherSelect value={teacher} onValueChange={onTeacher} teachers={teachers} allLabel="ทุกครู" placeholder="ทุกครู" className="w-full" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => { onSubject(''); onTeacher('') }}>ล้างตัวกรอง</Button>
              <Button onClick={() => setSheetOpen(false)}>ดู {rows.length} คลาส</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Row({ row, state, showBranch, onOpen }: { row: AttendanceRow; state: AttendanceState; showBranch: boolean; onOpen: () => void }) {
  const todo = state.tone === 'red'
  const Icon = ICON[state.icon]
  return (
    <div className="agenda-row">
      <button type="button" onClick={onOpen} className="agenda-main m-pressable press-flat">
        <span className="agenda-time num">
          <span className="agenda-start">{row.startTime.slice(0, 5)}</span>
          <span className="agenda-end">{row.endTime.slice(0, 5)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            {row.subject && <SubjectBadge name={row.subject.name} color={row.subject.color} size="sm" />}
            {row.actualTeacher && <Pill tone="amber" size="sm">สอนแทน</Pill>}
            {showBranch && <BranchBadge branchId={row.branchId} name={row.branch?.name} size="sm" />}
          </span>
          <span className="agenda-meta">
            {[teacherLabel(row.actualTeacher || row.teacher), row.room?.name, `${row.enrolledCount} คน`].filter(Boolean).join(' · ')}
          </span>
          <span className="block text-sm text-muted-foreground">
            ครั้งที่ <span className="num">{row.todaySchedule?.sessionNumber}{row.totalSessions ? `/${row.totalSessions}` : ''}</span>
          </span>
          {!todo && (
            <span className="agenda-state mt-1" data-tone={TONE[state.tone] ?? state.tone}><Icon />{state.label}</span>
          )}
        </span>
      </button>
      {todo && <button type="button" onClick={onOpen} className="tone-btn m-pressable" data-tone="red">เช็คชื่อ</button>}
    </div>
  )
}
