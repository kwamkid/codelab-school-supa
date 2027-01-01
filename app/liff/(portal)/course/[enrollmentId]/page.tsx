'use client'

// หน้าคอร์สหนึ่งคอร์สของลูก — เหลือกี่ครั้ง จบวันไหน ยอดค้าง ทุกครั้งในคอร์ส และต่อคอร์ส

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { LiffPageHeader } from '@/components/liff/page-header'
import { LiffSection } from '@/components/liff/parts'
import { CourseBricks, brickState, brickVars } from '@/components/liff/course-bricks'
import { PaySheet } from '@/components/liff/pay-sheet'
import { RenewSheet } from '@/components/liff/renew-sheet'
import { useFamilyCourses } from '@/hooks/useFamilyCourses'
import { usePageRefresh } from '@/hooks/usePageRefresh'
import { kidName } from '@/lib/line/kid-name'
import { formatNumber, thaiDateLabel, thaiFullWeekdayDateLabel, thaiWeekdayDateLabel } from '@/lib/format'
import type { CourseSession } from '@/lib/supabase/services/liff-courses'
import { tr } from '@/lib/i18n/parent'

function stateText(s: CourseSession, isLast: boolean): string {
  switch (s.state) {
    case 'attended': return tr('มาเรียน')
    case 'done': return tr('เรียนแล้ว')
    case 'madeup': return tr('เรียนชดเชยแล้ว')
    case 'missed': return tr('ไม่ได้มา')
    case 'leave': return s.makeupDate ? tr('ลา · ชดเชย {0}', thaiDateLabel(s.makeupDate, { year: false })) : tr('ลา · รอนัดชดเชย')
    case 'next': return isLast ? tr('คาบถัดไป · คาบสุดท้าย') : tr('คาบถัดไป')
    default: return isLast ? tr('คาบสุดท้าย') : ''
  }
}

export default function CoursePage() {
  const router = useRouter()
  const { enrollmentId } = useParams<{ enrollmentId: string }>()
  const { data, failed } = useFamilyCourses()
  const [renewOpen, setRenewOpen] = useState(false)
  const [payOpen, setPayOpen] = useState(false)
  usePageRefresh()

  const back = () => router.push('/liff')
  const course = data?.courses.find((c) => c.enrollmentId === enrollmentId)

  if (!course) {
    return (
      <>
        <LiffPageHeader title={tr('คอร์สเรียน')} onBack={back} />
        <div className="liff-body">
          {data || failed
            ? <p className="soft-card soft-card-note">{data ? tr('ไม่พบคอร์สนี้') : tr('โหลดข้อมูลไม่สำเร็จ ลองดึงหน้าลงเพื่อโหลดใหม่')}</p>
            : <div className="soft-card space-y-3 py-4"><Skeleton className="h-8 w-40" /><Skeleton className="h-5 w-full" /><Skeleton className="h-64 w-full" /></div>}
        </div>
      </>
    )
  }

  const kid = kidName(course.studentName)
  const lastId = course.sessions[course.sessions.length - 1]?.scheduleId
  const branch = data?.branches.find((b) => b.id === course.branchId)
  const canRenew = (course.ending || course.finished) && !course.renewedTo

  return (
    <>
      <LiffPageHeader title={tr('คอร์สของ{0}', kid)} onBack={back} />
      <div className={canRenew ? 'liff-body pb-20' : 'liff-body'}>
        <div className="soft-card space-y-3 py-4">
          <div>
            <h2 className="text-xl font-bold leading-snug">{course.finished ? tr('เรียนจบแล้ว') : tr('เหลืออีก {0} ครั้ง', course.remaining)}</h2>
            <p className="font-semibold">{course.subjectName}</p>
            <p className="text-muted-foreground">{tr('จบ{0} · {1}-{2} น.', thaiFullWeekdayDateLabel(course.endDate), course.startTime, course.endTime)}</p>
            {(branch?.name || course.branchName) && <p className="text-muted-foreground">{tr('สาขา{0}', branch?.name || course.branchName)}</p>}
          </div>
          <CourseBricks course={course} large />
          {course.renewedTo && <p className="text-muted-foreground">{tr('ลงเรียนต่อแล้ว · {0} เริ่ม {1}', course.renewedTo.subjectName, thaiWeekdayDateLabel(course.renewedTo.startDate))}</p>}
        </div>

        {course.unpaid > 0 && (
          <div className="soft-card flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-muted-foreground">{tr('ค่าเรียนค้างชำระ')}</p>
              <p className="liff-amount">{tr('{0} บาท', formatNumber(course.unpaid))}</p>
            </div>
            <Button variant="secondary" onClick={() => setPayOpen(true)}>{tr('แจ้งโอน')}</Button>
          </div>
        )}

        <LiffSection title={tr('ทุกครั้งในคอร์ส')}>
          <div className="soft-card" style={brickVars(course)}>
            {[...course.sessions].reverse().map((s) => (
              <div key={s.scheduleId} className="soft-row">
                <span className="course-no" data-state={brickState(s.state)}>{s.number}</span>
                <span className={s.state === 'next' ? 'ml-1 flex-1 font-bold' : 'ml-1 flex-1'}>{thaiWeekdayDateLabel(s.date)}</span>
                <span className="text-right text-muted-foreground">{stateText(s, s.scheduleId === lastId)}</span>
              </div>
            ))}
          </div>
        </LiffSection>
      </div>

      {canRenew && (
        <div className="liff-bottom-bar">
          <Button size="lg" className="w-full" onClick={() => setRenewOpen(true)}>{tr('ต่อคอร์สให้{0}', kid)}</Button>
        </div>
      )}
      <RenewSheet course={renewOpen ? course : null} onClose={() => setRenewOpen(false)} />
      <PaySheet course={payOpen ? course : null} branches={data?.branches ?? []} onClose={() => setPayOpen(false)} />
    </>
  )
}
