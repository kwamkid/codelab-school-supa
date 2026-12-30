'use client'

// components/dashboard/day-agenda.tsx — the day's sessions as a time list (phone app shell).
// Desktop shows the same events as a time × room grid (daily-timetable.tsx).
// The timetable RPC has no attendance, so "มา 4/5" and "ลา 1" come from two small queries here.

import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, CircleAlert, CircleX } from 'lucide-react'
import type { TimetableEvent } from '@/components/dashboard/daily-timetable'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Pill } from '@/components/ui/pill'
import { SkeletonRows } from '@/components/ui/skeleton'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { getClient } from '@/lib/supabase/client'
import { bangkokParts, bangkokToday } from '@/lib/format'
import { cn } from '@/lib/utils'

interface SessionCount { came: number; checked: number; leave: number }

/** check-in opens this long before the class starts */
const EARLY_MINUTES = 30
export const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const hhmm = (t: string) => t.slice(0, 5)

function useSessionCounts(events: TimetableEvent[]) {
  const [counts, setCounts] = useState<Record<string, SessionCount>>({})
  useEffect(() => {
    const ids = events.filter((e) => e.event_type === 'class').map((e) => e.schedule_id)
    if (!ids.length) { setCounts({}); return }
    let stale = false
    const db = getClient()
    Promise.all([
      db.from('attendance').select('schedule_id,status').in('schedule_id', ids),
      db.from('makeup_classes').select('original_schedule_id').in('original_schedule_id', ids).in('status', ['pending', 'scheduled']),
    ]).then(([att, leave]) => {
      if (stale) return
      if (att.error || leave.error) { console.error('day agenda counts:', att.error || leave.error); return }
      const next: Record<string, SessionCount> = {}
      const at = (id: string) => (next[id] ??= { came: 0, checked: 0, leave: 0 })
      for (const r of att.data as { schedule_id: string; status: string }[]) {
        at(r.schedule_id).checked += 1
        if (r.status === 'present' || r.status === 'late') at(r.schedule_id).came += 1
      }
      for (const r of leave.data as { original_schedule_id: string }[]) at(r.original_schedule_id).leave += 1
      setCounts(next)
    })
    return () => { stale = true }
  }, [events])
  return counts
}

/** Thai wall clock, re-read every minute */
export function useNow() {
  const read = () => ({ today: bangkokToday(), minute: minutes(bangkokParts(new Date().toISOString()).time) })
  const [now, setNow] = useState(read)
  useEffect(() => {
    const timer = setInterval(() => setNow(read()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function DayAgenda({ events, date, loading, showBranch, onOpen, onCheckIn }: {
  events: TimetableEvent[]
  /** YYYY-MM-DD */
  date: string
  loading: boolean
  showBranch?: boolean
  onOpen: (event: TimetableEvent) => void
  onCheckIn: (event: TimetableEvent) => void
}) {
  const counts = useSessionCounts(events)
  const now = useNow()
  const rows = useMemo(
    () => [...events].sort((a, b) => a.start_time.localeCompare(b.start_time) || a.end_time.localeCompare(b.end_time)),
    [events],
  )

  if (loading && !rows.length) return <div className="soft-card py-4"><SkeletonRows count={4} /></div>
  if (!rows.length) return <p className="soft-card soft-card-note">ไม่มีคาบเรียนวันนี้</p>

  return (
    <div className={cn('soft-card transition-opacity', loading && 'pointer-events-none opacity-60')}>
      {rows.map((e) => {
        const isClass = e.event_type === 'class'
        const count = isClass ? counts[e.schedule_id] : undefined
        // a session can be saved half-way: count against the class size, not only the rows saved
        const total = Math.max(count?.checked ?? 0, e.enrolled_count ?? 0)
        const start = minutes(e.start_time)
        const live = date === now.today && now.minute >= start && now.minute < minutes(e.end_time)
        const canCheck = date < now.today || (date === now.today && now.minute >= start - EARLY_MINUTES)
        const people = count?.checked
          ? `มา ${count.came}/${total}`
          : [`${e.enrolled_count ?? 0} คน`, count?.leave ? `ลา ${count.leave}` : null].filter(Boolean).join(' · ')
        const meta = isClass
          ? [e.teacher_name, e.room_name, people]
          : [e.student_info, e.subject_name, e.teacher_name]

        return (
          <div key={`${e.event_type}-${e.schedule_id}`} className="agenda-row">
            <button type="button" onClick={() => onOpen(e)} className="agenda-main m-pressable press-flat">
              <span className="agenda-time num">
                <span className="agenda-start">{hhmm(e.start_time)}</span>
                <span className="agenda-end">{hhmm(e.end_time)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  {isClass
                    ? <SubjectBadge name={e.subject_name} color={e.subject_color} size="sm" />
                    : <Pill tone={e.event_type === 'trial' ? 'teal' : 'amber'} size="sm">{e.event_type === 'trial' ? 'ทดลองเรียน' : 'เรียนชดเชย'}</Pill>}
                  {live && <Pill tone="green" size="sm">กำลังเรียน</Pill>}
                  {showBranch && <BranchBadge branchId={e.branch_id} name={e.branch_name} size="sm" />}
                </span>
                <span className="agenda-meta">{meta.filter(Boolean).join(' · ')}</span>
              </span>
            </button>
            <SessionState event={e} count={count} total={total} canCheck={canCheck} onCheckIn={() => onCheckIn(e)} />
          </div>
        )
      })}
    </div>
  )
}

function SessionState({ event, count, total, canCheck, onCheckIn }: {
  event: TimetableEvent; count?: SessionCount; total: number; canCheck: boolean; onCheckIn: () => void
}) {
  if (event.event_type === 'class') {
    if (count?.checked && count.checked >= total) {
      return count.came === total
        ? <span className="agenda-state" data-tone="green"><CircleCheck />ครบ</span>
        : <span className="agenda-state" data-tone="yellow"><CircleAlert />ไม่ครบ</span>
    }
  } else {
    if (event.schedule_status === 'attended') return <span className="agenda-state" data-tone="green"><CircleCheck />มาแล้ว</span>
    if (event.schedule_status === 'absent') return <span className="agenda-state" data-tone="red"><CircleX />ไม่มา</span>
    if (event.schedule_status === 'completed') return <span className="agenda-state" data-tone="green"><CircleCheck />เช็คแล้ว</span>
  }
  if (!canCheck) return null
  const isClass = event.event_type === 'class'
  return (
    <button type="button" onClick={onCheckIn} className="tone-btn m-pressable" data-tone={isClass ? 'red' : 'aqua'}>
      {!isClass ? 'มาไหม' : count?.checked ? 'เช็คต่อ' : 'เช็คชื่อ'}
    </button>
  )
}
