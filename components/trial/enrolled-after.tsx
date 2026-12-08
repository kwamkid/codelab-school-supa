'use client'

// "ลงคอร์สแล้ว" hint for trial bookings still at เรียนแล้ว (completed): the
// family enrolled after the trial but nobody pressed ลงทะเบียน. Data from
// /api/admin/trial/enrolled-after (one request for the whole list). Admin
// confirms → status converted; nothing moves on its own.

import { useCallback, useEffect, useState } from 'react'
import { authFetch } from '@/lib/auth-fetch'
import { Pill } from '@/components/ui/pill'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { Tooltip } from '@/components/ui/tooltip'
import { thaiDateLabel } from '@/lib/format'

export interface EnrolledCourse {
  student: string
  subject: string
  subjectColor: string | null
  startDate: string
  enrolledAt: string
}

export type EnrolledMatches = Record<string, EnrolledCourse[]>

export function useTrialEnrolledAfter() {
  const [matches, setMatches] = useState<EnrolledMatches>({})
  const reload = useCallback(async () => {
    try {
      const res = await authFetch('/api/admin/trial/enrolled-after')
      if (res.ok) setMatches((await res.json()).matches || {})
    } catch { /* hint just doesn't show */ }
  }, [])
  useEffect(() => { reload() }, [reload])
  return { matches, reload }
}

/** One line per course: "Python 1  น้องเอ · เริ่ม 12 ธ.ค. 69" — plain text for confirm dialogs. */
export function enrolledCoursesText(courses: EnrolledCourse[]): string {
  return courses.map((c) => `• ${c.subject} — ${c.student} · เริ่ม ${thaiDateLabel(c.startDate)}`).join('\n')
}

/** Status-cell hint: green "ลงคอร์สแล้ว" + the first courses; the rest in a tooltip. */
export function EnrolledAfterInfo({ courses, max = 2 }: { courses: EnrolledCourse[]; max?: number }) {
  const shown = courses.slice(0, max)
  const rest = courses.length - shown.length
  return (
    <div className="mt-1.5 space-y-1">
      <Tooltip label={`ครอบครัวนี้ลงคอร์สหลังวันทดลองแล้ว (ดูจากเบอร์โทร)\n${enrolledCoursesText(courses)}`}>
        <Pill tone="emerald" size="xs">ลงคอร์สแล้ว{rest > 0 ? ` (${courses.length})` : ''}</Pill>
      </Tooltip>
      {shown.map((c, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1">
          <SubjectBadge name={c.subject} color={c.subjectColor} size="xs" />
          <span className="text-sm text-gray-500">{c.student}</span>
        </div>
      ))}
    </div>
  )
}
