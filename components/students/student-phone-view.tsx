'use client'

// components/students/student-phone-view.tsx — /students and /students/allergies on phones (app shell):
// one card per child with a call button. State, data and actions stay in the pages; desktop shows the DataTable.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Camera, ChevronRight, Pencil, SlidersHorizontal, Trash2, UserRound } from 'lucide-react'
import { CallButton } from '@/components/followups/parts'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Field } from '@/components/ui/form-layout'
import { FormSelect, type FormSelectOption } from '@/components/ui/form-select'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill, type PillTone } from '@/components/ui/pill'
import { RowActionMenu } from '@/components/ui/row-actions'
import { SearchInput } from '@/components/ui/search-input'
import { SkeletonRows } from '@/components/ui/skeleton'
import { SubjectBadge } from '@/components/ui/subject-badge'
import SubjectSearchSelect from '@/components/ui/subject-search-select'
import { allergyText } from '@/lib/allergy'
import { thaiDateLabel } from '@/lib/format'
import type { Student, Subject } from '@/types/models'

const PAGE = 20

export type StudentCardData = Student & { parentName: string; parentPhone: string }

export interface StudentCardClass {
  classId: string
  subjectName: string
  subjectColor?: string | null
  startDate?: string | null
  endDate?: string | null
  status: { label: string; tone: PillTone }
  /** the child's other classes */
  others: number
}

export interface StudentSheetFilters { subject: string; gender: string; status: string; photo: string }

function StudentPerson({ student: s }: { student: StudentCardData }) {
  return (
    <Link href={`/parents/${s.parentId}/students/${s.id}/edit`} className="m-pressable block min-w-0 flex-1 space-y-1">
      <StudentInfo
        student={{ name: s.name, nickname: s.nickname, imageUrl: s.profileImage, birthdate: s.birthdate, schoolName: s.schoolName, gradeLevel: s.gradeLevel }}
        nicknameFirst
        size="lg"
        className="trial-card-kid"
      />
      <span className="block truncate pl-12 text-muted-foreground">ผู้ปกครอง {s.parentName}</span>
    </Link>
  )
}

export function StudentPhoneView<T extends StudentCardData>({
  students, loading, search, onSearch, chips, activeChip, onChip, filters, onFilters, defaults,
  subjects, genderOptions, statusOptions, photoOptions, allergyCount, info, deletingId, onPhoto, onDelete,
}: {
  students: T[]
  loading: boolean
  search: string
  onSearch: (value: string) => void
  chips: { value: string; label: string; count: number }[]
  activeChip: string
  onChip: (value: string) => void
  filters: StudentSheetFilters
  onFilters: (patch: Partial<StudentSheetFilters>) => void
  /** what "ล้างตัวกรอง" goes back to */
  defaults: StudentSheetFilters
  subjects: Subject[]
  genderOptions: FormSelectOption[]
  statusOptions: FormSelectOption[]
  photoOptions: FormSelectOption[]
  allergyCount: number
  info: (student: T) => StudentCardClass | undefined
  deletingId: string | null
  onPhoto: (student: T) => void
  /** super admin only, omitted for everyone else */
  onDelete?: (student: T) => void
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const filterKey = [search, activeChip, ...Object.values(filters)].join('|')
  useEffect(() => setLimit(PAGE), [filterKey])
  const used = (Object.keys(defaults) as (keyof StudentSheetFilters)[]).filter((k) => filters[k] !== defaults[k]).length

  return (
    <div className="space-y-3 pb-4">
      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={onSearch} placeholder="ค้นหาเด็ก ผู้ปกครอง โรงเรียน" className="app-search min-w-0 flex-1" />
        <button type="button" onClick={() => setSheetOpen(true)} className="class-filter-btn m-pressable"
          aria-label={used ? `ตัวกรอง ใช้อยู่ ${used} อย่าง` : 'ตัวกรอง'}>
          <SlidersHorizontal />
          {used > 0 && <span className="class-filter-count num">{used}</span>}
        </button>
      </div>

      <div className="app-chips" role="group" aria-label="สถานะเรียน">
        {chips.map((c) => (
          <button key={c.value} type="button" aria-pressed={c.value === activeChip} onClick={() => onChip(c.value)} className="app-chip m-pressable">
            {c.label} {!loading && <span className="num opacity-80">{c.count}</span>}
          </button>
        ))}
      </div>

      {allergyCount > 0 && (
        <Link href="/students/allergies" className="tone-btn m-pressable w-full gap-2" data-tone="red">
          <AlertTriangle className="size-5 shrink-0" />
          <span className="flex-1">เด็กที่มีประวัติแพ้ <span className="num">{allergyCount}</span> คน</span>
          <ChevronRight className="size-5 shrink-0" aria-hidden />
        </Link>
      )}

      {loading ? (
        <div className="soft-card py-4"><SkeletonRows count={6} /></div>
      ) : students.length === 0 ? (
        <p className="soft-card soft-card-note">ไม่พบนักเรียน ลองปรับคำค้นหรือตัวกรอง</p>
      ) : (
        students.slice(0, limit).map((s) => (
          <StudentCard
            key={s.id}
            student={s}
            cls={info(s)}
            photoFirst={filters.photo === 'missing'}
            deleting={deletingId === s.id}
            onPhoto={() => onPhoto(s)}
            onDelete={onDelete && (() => onDelete(s))}
          />
        ))
      )}

      {!loading && students.length > limit && (
        <Button variant="secondary" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
          ดูเพิ่ม (เหลืออีก {students.length - limit} คน)
        </Button>
      )}

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>ตัวกรอง</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field label="วิชา">
              <SubjectSearchSelect subjects={subjects} value={filters.subject} onValueChange={(subject) => onFilters({ subject })} allLabel="ทุกวิชา" />
            </Field>
            <Field label="รูปถ่าย">
              <FormSelect value={filters.photo} onValueChange={(photo) => onFilters({ photo })} options={photoOptions} />
            </Field>
            <Field label="เพศ">
              <FormSelect value={filters.gender} onValueChange={(gender) => onFilters({ gender })} options={genderOptions} />
            </Field>
            <Field label="บัญชี">
              <FormSelect value={filters.status} onValueChange={(status) => onFilters({ status })} options={statusOptions} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => onFilters(defaults)}>ล้างตัวกรอง</Button>
              <Button onClick={() => setSheetOpen(false)}>{loading ? 'ดูรายชื่อ' : `ดู ${students.length} คน`}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function StudentCard({ student: s, cls, photoFirst, deleting, onPhoto, onDelete }: {
  student: StudentCardData
  cls?: StudentCardClass
  /** the "no photo yet" list: camera button instead of the call button */
  photoFirst: boolean
  deleting: boolean
  onPhoto: () => void
  onDelete?: () => void
}) {
  const confirm = useConfirm()
  const allergy = allergyText(s.allergies)
  const kid = s.nickname || s.name

  const askDelete = async () => {
    const ok = await confirm({
      title: 'ยืนยันการลบนักเรียน',
      description: `คุณต้องการลบ ${kid} ใช่หรือไม่? ไม่สามารถลบนักเรียนที่มีประวัติการลงทะเบียนเรียนได้`,
      confirmText: 'ลบนักเรียน',
      destructive: true,
    })
    if (ok) onDelete?.()
  }

  return (
    <article className="soft-card class-card">
      <div className="space-y-2.5 py-3.5">
        <div className="class-card-tags">
          {cls ? <Pill tone={cls.status.tone} size="sm">{cls.status.label}</Pill> : <Pill size="sm">ยังไม่เคยลงเรียน</Pill>}
          {!s.isActive && <Pill tone="red" size="sm">ไม่ใช้งาน</Pill>}
        </div>
        <div className="flex items-center gap-3">
          <StudentPerson student={s} />
          {photoFirst ? (
            <button type="button" onClick={onPhoto} aria-label={`ถ่ายรูป ${kid}`} data-tone="blue" className="follow-call m-pressable"><Camera /></button>
          ) : s.parentPhone && <CallButton phone={s.parentPhone} name={kid} />}
        </div>
        {allergy && <p className="tone-ink line-clamp-2 break-words font-semibold" data-tone="red">แพ้: {allergy}</p>}
      </div>

      {cls && (
        <Link href={`/classes/${cls.classId}`} className="soft-row m-pressable border-t">
          <span className="min-w-0 flex-1 space-y-1">
            <SubjectBadge name={cls.subjectName} color={cls.subjectColor} size="sm" />
            <span className="block truncate text-sm text-muted-foreground">
              {[
                (cls.startDate || cls.endDate) && `${cls.startDate ? thaiDateLabel(cls.startDate, { year: true }) : '-'} ถึง ${cls.endDate ? thaiDateLabel(cls.endDate, { year: true }) : '-'}`,
                cls.others > 0 && `อีก ${cls.others} คลาส`,
              ].filter(Boolean).join(' · ')}
            </span>
          </span>
          <ChevronRight className="soft-row-chevron" aria-hidden />
        </Link>
      )}

      <div className="class-card-corner">
        <RowActionMenu label="จัดการนักเรียน">
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onPhoto} className="min-h-11 text-base"><Camera />ถ่ายรูป</DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11 text-base">
              <Link href={`/parents/${s.parentId}/students/${s.id}/edit`}><Pencil />แก้ไข</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="min-h-11 text-base">
              <Link href={`/parents/${s.parentId}`}><UserRound />ดูผู้ปกครอง</Link>
            </DropdownMenuItem>
            {onDelete && (
              <DropdownMenuItem variant="destructive" disabled={deleting} onSelect={askDelete} className="min-h-11 text-base">
                <Trash2 />ลบนักเรียน
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </RowActionMenu>
      </div>
    </article>
  )
}

export function AllergyPhoneList({ students, loading, search, onSearch }: {
  students: (StudentCardData & { allergy: string })[]
  loading: boolean
  search: string
  onSearch: (value: string) => void
}) {
  return (
    <div className="space-y-3">
      <SearchInput value={search} onChange={onSearch} placeholder="ค้นหาเด็ก หรือสิ่งที่แพ้" className="app-search" />
      {loading ? (
        <div className="soft-card py-4"><SkeletonRows count={6} /></div>
      ) : students.length === 0 ? (
        <p className="soft-card soft-card-note">{search ? 'ไม่พบรายการ' : 'ไม่มีนักเรียนที่มีประวัติแพ้'}</p>
      ) : (
        <>
          <p className="text-muted-foreground"><span className="num">{students.length}</span> คน</p>
          {students.map((s) => (
            <article key={s.id} className="soft-card space-y-3 py-3.5">
              <p className="enroll-note break-words font-semibold" data-tone="red"><AlertTriangle /><span className="min-w-0">{s.allergy}</span></p>
              <div className="flex items-center gap-3">
                <StudentPerson student={s} />
                {s.parentPhone && <CallButton phone={s.parentPhone} name={s.nickname || s.name} />}
              </div>
              {s.specialNeeds?.trim() && <p className="tone-ink break-words" data-tone="orange">ความต้องการพิเศษ: {s.specialNeeds}</p>}
            </article>
          ))}
        </>
      )}
    </div>
  )
}
