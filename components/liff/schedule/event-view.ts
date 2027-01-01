// How one calendar event of the parent schedule reads: whose, when, status, and what may be done with it.
// Shared by the month list, the per-course list and the detail sheet.

import type { ScheduleEvent } from '@/components/liff/schedule-calendar'
import type { PillTone } from '@/components/ui/pill'
import { tr } from '@/lib/i18n/parent'

const p2 = (n: number) => String(n).padStart(2, '0')
/** events are revived in the phone's own time (= the naive Thai string), so read local parts */
export const eventYmd = (e: ScheduleEvent) => `${e.start.getFullYear()}-${p2(e.start.getMonth() + 1)}-${p2(e.start.getDate())}`
const hm = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`
export const timeRange = (e: ScheduleEvent) => tr('{0}-{1} น.', hm(e.start), hm(e.end))
/** '10:00:00 - 12:00:00' → '10:00-12:00 น.' */
export const shortTimes = (v?: string) => (v ? tr('{0} น.', v.replace(/(\d\d:\d\d):\d\d/g, '$1').replace(/\s*-\s*/, '-')) : '')
export const kidOf = (e: ScheduleEvent) => e.extendedProps.studentNickname || e.extendedProps.studentName

const isAway = (e: ScheduleEvent) => ['absent', 'leave-requested'].includes(e.extendedProps.status || '') || !!e.extendedProps.hasMakeupRequest

/** null = a normal lesson still to come */
export function sessionStatus(e: ScheduleEvent): { label: string; tone: PillTone } | null {
  const past = e.end < new Date()
  if (e.extendedProps.type === 'class' && isAway(e)) {
    if (e.extendedProps.makeupScheduled) return { label: tr('นัดชดเชยแล้ว'), tone: 'violet' }
    return past ? { label: tr('ไม่ได้มา'), tone: 'amber' } : { label: tr('ลาแล้ว'), tone: 'amber' }
  }
  return past || e.extendedProps.status === 'completed' ? { label: tr('เรียนแล้ว'), tone: 'green' } : null
}

/**
 * leave  = ask for leave in the app (up to the day before: the server refuses the lesson day itself)
 * today  = lesson later today → through the admin
 * cancel = the family's own leave, no makeup day booked yet (same rule as cancelLeave on the server)
 */
export function leaveAction(e: ScheduleEvent): 'leave' | 'today' | 'cancel' | null {
  const p = e.extendedProps
  const now = new Date()
  if (p.type !== 'class' || e.start <= now) return null
  const isToday = e.start.toDateString() === now.toDateString()
  if (isAway(e)) return !isToday && p.status === 'leave-requested' && !p.makeupScheduled && p.makeupId && p.makeupRequestedVia === 'liff' ? 'cancel' : null
  if (p.status === 'completed') return null
  return isToday ? 'today' : 'leave'
}
