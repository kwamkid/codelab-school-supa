'use client'

// One course on the parent home: progress bricks, lessons left, end day, "ต่อคอร์ส" when it ends soon.

import { Button } from '@/components/ui/button'
import { StudentBadge } from '@/components/ui/student-badge'
import { CourseBricks } from '@/components/liff/course-bricks'
import { thaiWeekdayDateLabel } from '@/lib/format'
import type { FamilyCourse } from '@/lib/supabase/services/liff-courses'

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
          <b className="font-semibold text-foreground">เหลือ {course.remaining} ครั้ง</b> · จบ {thaiWeekdayDateLabel(course.endDate)}
        </p>
        {course.ending && !course.renewedTo && <Button onClick={onRenew}>ต่อคอร์ส</Button>}
      </div>
      {course.renewedTo && <p className="text-muted-foreground">ลงเรียนต่อแล้ว · {course.renewedTo.subjectName} เริ่ม {thaiWeekdayDateLabel(course.renewedTo.startDate)}</p>}
    </article>
  )
}
