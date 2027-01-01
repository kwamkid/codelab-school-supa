'use client'

// One course on the parent home: progress bricks, lessons left, end day, "ต่อคอร์ส" when it ends soon.

import { Button } from '@/components/ui/button'
import { StudentBadge } from '@/components/ui/student-badge'
import { CourseBricks } from '@/components/liff/course-bricks'
import { thaiWeekdayDateLabel } from '@/lib/format'
import type { FamilyCourse } from '@/lib/supabase/services/liff-courses'
import { tr } from '@/lib/i18n/parent'

export function CourseCard({ course, onOpen, onRenew }: { course: FamilyCourse; onOpen: () => void; onRenew: () => void }) {
  return (
    <article className="soft-card space-y-2.5 py-3">
      <button type="button" onClick={onOpen} className="press-flat block w-full space-y-2.5 text-left">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-lg font-bold leading-snug">{course.subjectName}</span>
          <StudentBadge name={course.studentName} size="md" />
        </span>
        <CourseBricks course={course} />
      </button>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-muted-foreground">
          <b className="font-semibold text-foreground">{tr('เหลือ {0} ครั้ง', course.remaining)}</b>{' '}{tr('· จบ {0}', thaiWeekdayDateLabel(course.endDate))}
        </p>
        {course.ending && !course.renewedTo && <Button onClick={onRenew}>{tr('ต่อคอร์ส')}</Button>}
      </div>
      {course.renewedTo && <p className="text-muted-foreground">{tr('ลงเรียนต่อแล้ว · {0} เริ่ม {1}', course.renewedTo.subjectName, thaiWeekdayDateLabel(course.renewedTo.startDate))}</p>}
    </article>
  )
}
