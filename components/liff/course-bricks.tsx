'use client'

// Lessons of one course as a row of bricks (parent home + course page). Look: `.course-brick*` in globals.css.

import type { CSSProperties } from 'react'
import type { CourseSessionState, FamilyCourse } from '@/lib/supabase/services/liff-courses'
import { tr } from '@/lib/i18n/parent'

export const brickState = (s: CourseSessionState): 'done' | 'off' | 'next' | 'todo' =>
  s === 'attended' || s === 'done' || s === 'madeup' ? 'done' : s === 'missed' || s === 'leave' ? 'off' : s === 'next' ? 'next' : 'todo'

const FALLBACK = 'var(--tone-blue)'

/** `--brick` = the subject colour; put it on the element that holds bricks or `.course-no` marks */
export const brickVars = (course: Pick<FamilyCourse, 'subjectColor'>, n?: number) =>
  ({ '--brick': course.subjectColor || FALLBACK, ...(n ? { '--brick-n': n } : {}) }) as CSSProperties

export function CourseBricks({ course, large }: { course: FamilyCourse; large?: boolean }) {
  if (!course.total) return null
  const perRow = course.total <= 12 ? course.total : 10
  return (
    <div
      role="img"
      aria-label={tr('ผ่านไป {0} จาก {1} ครั้ง', course.total - course.remaining, course.total)}
      className={large ? 'course-bricks course-bricks-lg' : 'course-bricks'}
      style={brickVars(course, perRow)}
    >
      {course.sessions.map((s) => <span key={s.scheduleId} className="course-brick" data-state={brickState(s.state)} />)}
    </div>
  )
}
