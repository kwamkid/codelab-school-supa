'use client'

// components/trial/trial-booking-cards.tsx — bookings as cards grouped by booking day (phone app shell).
// Desktop shows the same rows in the DataTable of app/(admin)/trial/page.tsx.

import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { TestTube } from 'lucide-react'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { StudentInfo } from '@/components/ui/person-info'
import { Pill } from '@/components/ui/pill'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { EnrolledAfterInfo, type EnrolledMatches } from '@/components/trial/enrolled-after'
import { addDaysYmd, bangkokParts, bangkokToday, thaiDateLabel, THAI_WEEKDAYS_SHORT } from '@/lib/format'
import type { Subject, TrialBooking } from '@/types/models'

const STEP = 20

/** First `STEP` rows, then "ดูเพิ่ม" — remount (key) to start over when the filter changes. */
export function useShowMore<T>(rows: T[]) {
  const [limit, setLimit] = useState(STEP)
  const left = rows.length - limit
  return {
    shown: rows.slice(0, limit),
    more: left > 0 ? (
      <Button variant="secondary" className="w-full" onClick={() => setLimit((n) => n + STEP)}>
        ดูเพิ่ม (เหลืออีก {left})
      </Button>
    ) : null,
  }
}

function dayTitle(ymd: string): string {
  if (!ymd) return 'ไม่ทราบวันที่จอง'
  const today = bangkokToday()
  if (ymd === today) return 'จองวันนี้'
  if (ymd === addDaysYmd(today, -1)) return 'จองเมื่อวาน'
  return `จอง ${THAI_WEEKDAYS_SHORT[new Date(`${ymd}T00:00:00`).getDay()]} ${thaiDateLabel(ymd)}`
}

export function TrialBookingCards({ bookings, createdAt, subjects, enrolled, showBranch, source, status, menu, actions, emptyMessage }: {
  /** newest first */
  bookings: TrialBooking[]
  createdAt: (booking: TrialBooking) => Date | null
  subjects: Map<string, Subject>
  enrolled: EnrolledMatches
  showBranch: boolean
  source: (booking: TrialBooking) => ReactNode
  /** only when the list mixes statuses */
  status?: (booking: TrialBooking) => ReactNode
  menu: (booking: TrialBooking) => ReactNode
  actions: (booking: TrialBooking) => ReactNode
  emptyMessage: string
}) {
  const rows = useMemo(
    () => bookings.map((booking) => ({ booking, ...bangkokParts(createdAt(booking)?.toISOString()) })),
    [bookings, createdAt],
  )
  const perDay = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const r of rows) counts[r.date] = (counts[r.date] ?? 0) + 1
    return counts
  }, [rows])
  const { shown, more } = useShowMore(rows)

  if (!rows.length) return <EmptyState icon={TestTube} title={emptyMessage} />

  const days: { date: string; rows: typeof rows }[] = []
  for (const r of shown) {
    const last = days[days.length - 1]
    if (last?.date === r.date) last.rows.push(r)
    else days.push({ date: r.date, rows: [r] })
  }

  return (
    <div className="space-y-5">
      {days.map((day) => (
        <section key={day.date} className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">{dayTitle(day.date)}</h2>
            <span className="shrink-0 text-muted-foreground">{perDay[day.date]} รายการ</span>
          </div>
          {day.rows.map(({ booking, time }) => (
            <article key={booking.id} className="soft-card trial-card">
              <div className="flex items-start gap-2">
                <Link href={`/trial/${booking.id}`} className="trial-card-main m-pressable">
                  {booking.students.map((student, i) => (
                    <div key={i} className="space-y-2">
                      <StudentInfo student={student} show={['age', 'grade', 'school']} size="lg" className="trial-card-kid" />
                      {student.subjectInterests.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {student.subjectInterests.map((id) => {
                            const subject = subjects.get(id)
                            return subject ? <SubjectBadge key={id} name={subject.name} color={subject.color} size="sm" /> : null
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-x-2 text-muted-foreground">
                    <span className="max-w-full truncate">ผู้ปกครอง {booking.parentName}</span>
                    {booking.parentPhone && <span className="num">{booking.parentPhone}</span>}
                  </div>
                </Link>
                <div className="flex shrink-0 items-center">
                  <span className="num text-sm text-muted-foreground">{time}</span>
                  {menu(booking)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {status?.(booking)}
                {source(booking)}
                {showBranch && <BranchBadge branchId={booking.branchId} size="sm" />}
                {booking.isTest && <Pill tone="amber" size="sm">ทดสอบ</Pill>}
              </div>
              {booking.status === 'completed' && enrolled[booking.id] && <EnrolledAfterInfo courses={enrolled[booking.id]} />}
              {actions(booking)}
            </article>
          ))}
        </section>
      ))}
      {more}
    </div>
  )
}
