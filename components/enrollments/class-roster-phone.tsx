'use client'

// components/enrollments/class-roster-phone.tsx — /enrollments/by-class/[classId] on phones (app shell):
// seats, search, one card per student. Data, search term and permissions stay in the page; desktop shows the DataTable.

import Link from 'next/link'
import { AlertCircle, Mail } from 'lucide-react'
import { PermissionGuard } from '@/components/auth/permission-guard'
import { Button } from '@/components/ui/button'
import { ParentInfo, StudentInfo } from '@/components/ui/person-info'
import { Pill, type PillTone } from '@/components/ui/pill'
import { SearchInput } from '@/components/ui/search-input'
import { allergyText } from '@/lib/allergy'
import type { Class, Enrollment, Parent, Student } from '@/types/models'

type RosterStudent = Student & { parent?: Parent; enrollment?: Enrollment }

const PAYMENT_TONE: Record<string, PillTone> = { paid: 'green', partial: 'orange', pending: 'amber' }

export function ClassRosterPhone({ classData, students, total, ageRange, paymentLabel, search, onSearch }: {
  classData: Class
  /** after the search */
  students: RosterStudent[]
  /** before the search */
  total: number
  ageRange: string
  paymentLabel: (s: RosterStudent) => string | null
  search: string
  onSearch: (value: string) => void
}) {
  const available = classData.maxStudents - classData.enrolledCount

  return (
    <div className="space-y-3">
      <dl className="soft-card enroll-stats">
        <div>
          <dt>นักเรียน</dt>
          <dd className="num">{classData.enrolledCount}/{classData.maxStudents}</dd>
        </div>
        <div data-tone={available === 0 ? 'red' : 'green'}>
          <dt>{available === 0 ? 'เต็มแล้ว' : 'ที่นั่งคงเหลือ'}</dt>
          <dd className="num tone-ink">{available}</dd>
        </div>
        <div>
          <dt>ช่วงอายุ (ปี)</dt>
          <dd className="num">{ageRange}</dd>
        </div>
      </dl>

      {classData.enrolledCount < classData.minStudents && (
        <p className="enroll-note" data-tone="yellow">
          <AlertCircle />
          <span>นักเรียนยังไม่ถึงขั้นต่ำ (ต้องการอย่างน้อย {classData.minStudents} คน)</span>
        </p>
      )}

      <SearchInput value={search} onChange={onSearch} placeholder="ค้นหานักเรียน ผู้ปกครอง เบอร์โทร" className="app-search" />

      <h2 className="pt-1 text-base font-semibold text-muted-foreground">รายชื่อนักเรียน ({students.length} คน)</h2>

      {students.length === 0 ? (
        <div className="soft-card soft-card-note space-y-3">
          <p>{total === 0 ? 'ยังไม่มีนักเรียนในคลาสนี้' : 'ไม่พบข้อมูลที่ค้นหา'}</p>
          {total === 0 && (
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <Button asChild><Link href="/enrollments/new">ลงทะเบียนนักเรียน</Link></Button>
            </PermissionGuard>
          )}
        </div>
      ) : (
        students.map((s) => {
          const allergy = allergyText(s.allergies)
          const status = s.enrollment?.payment.status
          return (
            <article key={s.enrollment?.id ?? s.id} className="soft-card space-y-3 py-3.5">
              <div className="flex items-start gap-2">
                <StudentInfo
                  student={{ name: s.name, nickname: s.nickname, birthdate: s.birthdate, gender: s.gender, imageUrl: s.profileImage }}
                  show={['nickname', 'gender', 'age']}
                  className="flex-1"
                />
                {status && <Pill tone={PAYMENT_TONE[status] ?? 'amber'} size="sm" className="shrink-0">{paymentLabel(s)}</Pill>}
              </div>
              {allergy && <p className="text-red-600">แพ้: {allergy}</p>}
              {s.parent && (
                <div className="space-y-1 border-t border-border pt-3">
                  <ParentInfo name={s.parent.displayName} phone={s.parent.phone} imageUrl={s.parent.pictureUrl} />
                  {s.parent.email && (
                    <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
                      <Mail className="size-4 shrink-0" />
                      <span className="truncate">{s.parent.email}</span>
                    </p>
                  )}
                </div>
              )}
            </article>
          )
        })
      )}
    </div>
  )
}
