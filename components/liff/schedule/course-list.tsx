// components/liff/schedule/course-list.tsx — the same lessons grouped by course ("รายคอร์ส")
'use client'

import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Pill } from '@/components/ui/pill'
import { StudentBadge } from '@/components/ui/student-badge'
import { LiffMore } from '@/components/liff/parts'
import type { ScheduleEvent } from '@/components/liff/schedule-calendar'
import { kidOf } from '@/components/liff/schedule/event-view'
import { SessionRow } from '@/components/liff/schedule/session-row'
import { tr } from '@/lib/i18n/parent'

// How many upcoming sessions to show per course before "ดูทั้งหมด".
const UPCOMING_PREVIEW = 4

export default function CourseList({ events, onOpen, onLeave }: {
  events: ScheduleEvent[]; onOpen: (e: ScheduleEvent) => void; onLeave: (e: ScheduleEvent) => void
}) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const now = new Date()

  const groups = new Map<string, ScheduleEvent[]>()
  for (const e of events) {
    if (e.extendedProps.type !== 'class') continue
    const key = `${e.classId}-${e.extendedProps.studentId}`
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  // running courses by their next lesson, then finished ones (latest first)
  const courses = Array.from(groups.entries())
    .map(([key, list]) => {
      const all = [...list].sort((a, b) => a.start.getTime() - b.start.getTime())
      return { key, first: all[0], past: all.filter((e) => e.end < now), coming: all.filter((e) => e.end >= now) }
    })
    .sort((a, b) => {
      const na = a.coming[0]?.start.getTime() ?? Infinity
      const nb = b.coming[0]?.start.getTime() ?? Infinity
      if (na !== nb) return na - nb
      return (b.past[b.past.length - 1]?.end.getTime() ?? 0) - (a.past[a.past.length - 1]?.end.getTime() ?? 0)
    })

  if (!courses.length) return <p className="soft-card soft-card-note">{tr('ไม่มีคอร์สเรียน')}</p>

  const row = (e: ScheduleEvent) => <SessionRow key={e.id} event={e} showSubject={false} onOpen={onOpen} onLeave={onLeave} />
  return (
    <div className="space-y-3">
      {courses.map(({ key, first, past, coming }) => {
        const p = first.extendedProps
        const open = expanded.has(key)
        const shown = open ? coming : coming.slice(0, UPCOMING_PREVIEW)
        return (
          <section key={key} className="soft-card py-3">
            <div className="flex items-start gap-2 pb-1">
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold leading-snug">{p.subjectName}</h3>
                <p className="text-muted-foreground">{[p.branchName, p.teacherName && tr('ครู{0}', p.teacherName.replace(/^ครู/, ''))].filter(Boolean).join(' · ')}</p>
              </div>
              <StudentBadge name={kidOf(first)} size="md" />
            </div>
            {!coming.length && <Pill>{tr('จบคอร์สแล้ว')}</Pill>}
            {shown.map(row)}
            {coming.length > shown.length && <LiffMore onClick={() => setExpanded(new Set([...expanded, key]))}>{tr('ดูอีก {0} คาบ', coming.length - shown.length)}</LiffMore>}
            {past.length > 0 && (
              <details className="group">
                <summary className="soft-row cursor-pointer select-none border-t">
                  <span className="flex-1 font-semibold">{tr('คาบที่ผ่านมา {0} คาบ', past.length)}</span>
                  <ChevronRight className="soft-row-chevron transition-transform group-open:rotate-90" />
                </summary>
                {past.map(row)}
              </details>
            )}
          </section>
        )
      })}
    </div>
  )
}
