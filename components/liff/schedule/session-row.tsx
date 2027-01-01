'use client'

// One lesson in a parent-schedule list: day, subject, time, place, "แจ้งลา" or its status. Tap = details.

import { StudentBadge } from '@/components/ui/student-badge'
import { Pill } from '@/components/ui/pill'
import { DateBlock } from '@/components/liff/parts'
import type { ScheduleEvent } from '@/components/liff/schedule-calendar'
import { eventYmd, kidOf, leaveAction, sessionStatus, timeRange } from '@/components/liff/schedule/event-view'
import { tr } from '@/lib/i18n/parent'

export function SessionRow({ event, showKid, showSubject = true, onOpen, onLeave }: {
  event: ScheduleEvent; showKid?: boolean; showSubject?: boolean; onOpen: (e: ScheduleEvent) => void; onLeave: (e: ScheduleEvent) => void
}) {
  const p = event.extendedProps
  const status = sessionStatus(event)
  const makeup = p.type === 'makeup'
  const no = !makeup && p.sessionNumber ? tr('ครั้งที่ {0}', p.sessionNumber) : ''
  return (
    <div className="soft-row">
      <button type="button" onClick={() => onOpen(event)} className="press-flat flex min-w-0 flex-1 items-center gap-3 text-left">
        <DateBlock date={eventYmd(event)} tone={makeup ? 'violet' : event.end < new Date() ? 'slate' : 'blue'} />
        <span className="min-w-0 flex-1">
          {showSubject && <span className="block font-semibold leading-snug">{p.subjectName}</span>}
          <span className={showSubject ? 'block text-muted-foreground' : 'block font-semibold'}>{timeRange(event)}{!showSubject && no && ` · ${no}`}</span>
          {showSubject && <span className="block text-muted-foreground">{[p.branchName, makeup ? tr('เรียนชดเชย') : no].filter(Boolean).join(' · ')}</span>}
          {showKid && <StudentBadge name={kidOf(event)} className="mt-1" />}
        </span>
      </button>
      {leaveAction(event) === 'leave'
        ? <button type="button" className="tone-btn" data-tone="slate" onClick={() => onLeave(event)}>{tr('แจ้งลา')}</button>
        : status && <Pill tone={status.tone}>{status.label}</Pill>}
    </div>
  )
}
