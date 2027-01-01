'use client'

// components/ui/person-info.tsx — THE way to show a parent or a student
// (owner 9 Dec 2026): avatar + name + the details you ask for with `show`.
// Lists show little, detail pages show everything — same component, same look.
//
//   <ParentInfo name phone imageUrl show={['phone']} />
//   <StudentInfo student={{ name, nickname, birthdate, schoolName, gradeLevel }} show={['age','school']} />
//
// Colours: parents = cool avatar palette (ParentBadge), students = their own
// identity colour (studentColor, same as StudentBadge/StudentChips).

import Link from 'next/link'
import { Phone, MessageCircle } from 'lucide-react'
import { cn, calculateAge } from '@/lib/utils'
import { PersonAvatar, PERSON_SIZES } from '@/components/ui/teacher-badge'
import { PARENT_PALETTE, PARENT_RING } from '@/components/ui/parent-badge'
import { studentColor } from '@/components/ui/student-badge'
import { Tooltip } from '@/components/ui/tooltip'
import { useStudentPhotoUrl } from '@/lib/student-photos'
import { tr } from '@/lib/i18n/core'

type Size = keyof typeof PERSON_SIZES

// ---------------------------------------------------------------- parent

export type ParentField = 'phone' | 'line'

export function ParentInfo({
  name, phone, imageUrl, lineLinked, href, show = ['phone'], size = 'md', avatar = true, className,
}: {
  name?: string | null
  phone?: string | null
  imageUrl?: string | null
  /** has a LINE account linked (shows a small LINE mark when 'line' is in show) */
  lineLinked?: boolean
  /** name becomes a link (e.g. /parents/<id>) */
  href?: string
  show?: ParentField[]
  size?: Size
  avatar?: boolean
  className?: string
}) {
  const label = name?.trim() || tr('ไม่ระบุชื่อ')
  const s = PERSON_SIZES[size]
  const nameEl = <span className="truncate font-medium text-gray-900 dark:text-gray-100">{label}</span>
  const detail = (show.includes('phone') && phone) || (show.includes('line') && lineLinked)
  return (
    <div className={cn('flex min-w-0 items-center gap-2', s.text, className)}>
      {avatar && <PersonAvatar name={label} imageUrl={imageUrl} size={size} palette={PARENT_PALETTE} ring={PARENT_RING} />}
      <div className="min-w-0">
        <Tooltip label={label} onlyWhenClipped>
          {href ? <Link href={href} className="block truncate hover:underline">{nameEl}</Link> : <div className="truncate">{nameEl}</div>}
        </Tooltip>
        {detail && (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            {show.includes('phone') && phone && (
              <a href={`tel:${phone}`} onClick={(e) => e.stopPropagation()} className="num inline-flex items-center gap-1 text-blue-600 hover:underline">
                <Phone className="h-3.5 w-3.5 shrink-0" />{phone}
              </a>
            )}
            {show.includes('line') && lineLinked && (
              <Tooltip label={tr('ผูก LINE แล้ว')}><MessageCircle className="h-4 w-4 text-green-600" /></Tooltip>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- student

/** "Grade 10" → "G10", "Year 7" → "Y7"; Thai levels (ป.5, ม.3) unchanged — keeps the meta line short */
export function shortGrade(level?: string | null): string | null {
  const v = level?.trim()
  if (!v) return null
  const m = v.match(/^(grade|year|yr|g|y)\.?\s*(\d{1,2})$/i)
  if (!m) return v
  return `${m[1][0].toUpperCase()}${m[2]}`
}

export type StudentField = 'nickname' | 'gender' | 'age' | 'school' | 'grade'

export interface StudentInfoData {
  name?: string | null
  nickname?: string | null
  birthdate?: Date | string | null
  /** 'M' | 'F' — shown as ชาย/หญิง when show includes 'gender' */
  gender?: string | null
  schoolName?: string | null
  gradeLevel?: string | null
  /** students.profile_image — photo instead of initials. A private storage path
   *  (student-photos bucket) is resolved to a signed URL automatically (batched). */
  imageUrl?: string | null
}

function ageOf(b: StudentInfoData['birthdate']): number | null {
  if (!b) return null
  const d = b instanceof Date ? b : new Date(b)
  if (Number.isNaN(d.getTime())) return null
  return calculateAge(d)
}

export function StudentInfo({
  student, show = ['nickname', 'age', 'school', 'grade'], size = 'md', avatar = true, nicknameFirst, href, className,
}: {
  student: StudentInfoData
  show?: StudentField[]
  size?: Size
  avatar?: boolean
  /** narrow rows: nickname is the title, the full name moves to the line under it */
  nicknameFirst?: boolean
  href?: string
  className?: string
}) {
  const name = student.name?.trim() || student.nickname?.trim() || tr('ไม่ระบุชื่อ')
  const nick = show.includes('nickname') && student.nickname?.trim() && student.nickname.trim() !== name ? student.nickname.trim() : null
  const age = show.includes('age') ? ageOf(student.birthdate) : null
  const school = show.includes('school') ? student.schoolName?.trim() : null
  const grade = show.includes('grade') ? shortGrade(student.gradeLevel) : null
  const gender = show.includes('gender') ? (student.gender === 'M' ? tr('ชาย') : student.gender === 'F' ? tr('หญิง') : null) : null
  // grade before school: school names are long and the line truncates at the end
  const flip = nicknameFirst && !!nick
  const meta = [flip ? name : null, gender, age != null ? tr('{0} ปี', age) : null, grade, school].filter(Boolean).join(' · ')
  const s = PERSON_SIZES[size]
  const photo = useStudentPhotoUrl(student.imageUrl)
  const title = (
    <span className="truncate font-medium text-gray-900 dark:text-gray-100">
      {flip ? nick : name}{nick && !flip && <span className="font-normal text-gray-500"> ({nick})</span>}
    </span>
  )
  return (
    <div className={cn('flex min-w-0 items-center gap-2', s.text, className)}>
      {avatar && <PersonAvatar name={student.nickname?.trim() || name} imageUrl={photo} size={size} palette={[studentColor(name)]} ring="ring-transparent" />}
      <div className="min-w-0">
        <Tooltip label={nick ? `${name} (${nick})` : name} onlyWhenClipped>
          {href ? <Link href={href} className="block truncate hover:underline">{title}</Link> : <div className="truncate">{title}</div>}
        </Tooltip>
        {meta && (
          <Tooltip label={meta} onlyWhenClipped>
            <div className="truncate text-sm text-gray-500">{meta}</div>
          </Tooltip>
        )}
      </div>
    </div>
  )
}
