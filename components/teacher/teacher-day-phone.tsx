'use client'

// components/teacher/teacher-day-phone.tsx — phone app shell view of the teacher home:
// 7-day strip · one card per session (time, who, slide + check-in buttons) · the next days as a compact list.
// Same rows as the desktop cards (get_teacher_schedule_range), nothing is fetched here.

import Link from 'next/link'
import { ClipboardCheck, Presentation, UserCheck } from 'lucide-react'
import { minutes, useNow } from '@/components/dashboard/day-agenda'
import { BranchBadge } from '@/components/ui/branch-badge'
import { Pill } from '@/components/ui/pill'
import { SkeletonRows } from '@/components/ui/skeleton'
import { SubjectBadge } from '@/components/ui/subject-badge'
import { Tooltip } from '@/components/ui/tooltip'
import { addDaysYmd, THAI_WEEKDAYS_SHORT, thaiDateLabel, thaiWeekdayDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { sessionText, studentNames, type ScheduleDay, type TeacherScheduleItem } from './teacher-day'

const weekday = (ymd: string) => THAI_WEEKDAYS_SHORT[new Date(`${ymd}T00:00:00`).getDay()].replace(/\.$/, '')

/** 7 days from `from`; a day outside the loaded range shows "–" until its data arrives */
export function TeacherWeekStrip({ from, days, selected, onPick }: {
  from: string
  days: ScheduleDay[]
  selected: string
  onPick: (date: string) => void
}) {
  const { today } = useNow()
  return (
    <div className="week-strip">
      {Array.from({ length: 7 }, (_, i) => addDaysYmd(from, i)).map((date) => {
        const day = days.find((d) => d.date === date)
        const load = !day ? '–' : day.items.length ? `${day.items.length} คาบ` : 'ว่าง'
        return (
          <button
            key={date}
            type="button"
            onClick={() => onPick(date)}
            aria-pressed={date === selected}
            aria-label={`${thaiWeekdayDateLabel(date)} ${load}`}
            className="week-day m-pressable press-flat"
          >
            <span className={cn('week-day-text', date === today && date !== selected && 'font-semibold text-primary')}>{weekday(date)}</span>
            <span className="week-day-num num">{Number(date.slice(8))}</span>
            <span className="week-day-text">{load}</span>
          </button>
        )
      })}
    </div>
  )
}

export function TeacherSessionList({ day, loading, failed, showBranch, onCheck }: {
  /** undefined = not loaded */
  day?: ScheduleDay
  loading: boolean
  failed: boolean
  showBranch?: boolean
  onCheck: (item: TeacherScheduleItem) => void
}) {
  const now = useNow()
  if (!day) {
    return failed
      ? <p className="soft-card soft-card-note">โหลดตารางสอนไม่สำเร็จ ดึงหน้าลงเพื่อลองใหม่</p>
      : <div className="soft-card py-4"><SkeletonRows count={3} /></div>
  }
  const isToday = day.date === now.today
  if (!day.items.length) {
    return <p className="soft-card soft-card-note">{isToday ? 'วันนี้ไม่มีคลาสสอน' : 'ไม่มีคลาสสอนในวันนี้'} พักผ่อนได้เลย 😊</p>
  }

  // the one filled button on the screen: today's session that is running, or the next one
  const focus = isToday
    ? day.items.find((it) => it.type !== 'trial' && it.schedule_status !== 'completed' && now.minute < minutes(it.end_time))
    : undefined

  return (
    <div className={cn('space-y-3 transition-opacity', loading && 'opacity-60')}>
      {day.items.map((it) => (
        <SessionCard
          key={`${it.type}-${it.schedule_id}`}
          item={it}
          live={isToday && now.minute >= minutes(it.start_time) && now.minute < minutes(it.end_time)}
          primary={it === focus}
          showBranch={showBranch}
          onCheck={() => onCheck(it)}
        />
      ))}
    </div>
  )
}

function SessionCard({ item, live, primary, showBranch, onCheck }: {
  item: TeacherScheduleItem; live: boolean; primary: boolean; showBranch?: boolean; onCheck: () => void
}) {
  const isClass = item.type === 'class'
  const people = `${item.students.length}${item.max_students != null ? `/${item.max_students}` : ''} คน`
  const meta = isClass
    ? [item.room_name, people, sessionText(item)]
    : [studentNames(item), item.subject_name, sessionText(item), item.room_name]
  const CheckIcon = isClass ? ClipboardCheck : UserCheck

  return (
    <article className="soft-card teach-card">
      <div className="flex items-center gap-2">
        <h3 className="teach-time num">{item.start_time}–{item.end_time}</h3>
        {isClass
          ? <SubjectBadge name={item.subject_name} color={item.subject_color} size="sm" className="min-w-0" />
          : <Pill tone={item.type === 'trial' ? 'teal' : 'amber'} size="sm">{item.type === 'trial' ? 'ทดลองเรียน' : 'เรียนชดเชย'}</Pill>}
      </div>
      <div className="text-muted-foreground">
        <p>{meta.filter(Boolean).join(' · ')}</p>
        {item.type !== 'trial' && <p className="truncate text-sm">{item.class_name}</p>}
      </div>

      <div className="flex flex-wrap gap-1.5 empty:hidden">
        {live && <Pill tone="green">กำลังเรียน</Pill>}
        {item.type === 'makeup' && item.schedule_status === 'completed' && <Pill tone="green">เช็คแล้ว</Pill>}
        {item.type === 'trial' && item.schedule_status === 'attended' && <Pill tone="green">มาแล้ว</Pill>}
        {item.type === 'trial' && item.schedule_status === 'absent' && <Pill tone="red">ไม่มา</Pill>}
        {showBranch && item.branch_name && <BranchBadge name={item.branch_name} />}
        {isClass && item.students.map((s, i) => (
          <Tooltip label={s.name} key={s.id || i}><span className="inline-flex"><Pill>{s.nickname || s.name}</Pill></span></Tooltip>
        ))}
      </div>

      {/* trial sessions have no slide and are not checked in here (same as desktop) */}
      {item.type !== 'trial' && (
        <div className="grid grid-cols-2 gap-2">
          {item.material_id && item.subject_id ? (
            <Link href={`/teaching/slides/${item.subject_id}/${item.material_id}`} className="tone-btn teach-btn m-pressable" data-tone="blue">
              <Presentation />เปิดสไลด์
            </Link>
          ) : (
            <button type="button" disabled className="tone-btn teach-btn" data-tone="slate">
              <Presentation />ยังไม่มีสไลด์
            </button>
          )}
          <button type="button" onClick={onCheck} className={cn('tone-btn teach-btn m-pressable', primary && 'teach-btn-main')} data-tone={isClass ? 'red' : 'aqua'}>
            <CheckIcon />{isClass ? 'เช็คชื่อ' : 'มาไหม'}
          </button>
        </div>
      )}
    </article>
  )
}

/** Days after the chosen one that have sessions; tap = open that day */
export function TeacherNextDays({ days, onPick }: { days: ScheduleDay[]; onPick: (date: string) => void }) {
  const busy = days.filter((d) => d.items.length)
  if (!busy.length) return null
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">วันถัดไป</h2>
        <span className="text-muted-foreground">{busy.reduce((n, d) => n + d.items.length, 0)} คาบ</span>
      </div>
      <div className="soft-card">
        {busy.map((d) => (
          <div key={d.date} className="agenda-row">
            <button type="button" onClick={() => onPick(d.date)} className="agenda-main m-pressable press-flat">
              <span className="agenda-time">
                <span className="agenda-start">{weekday(d.date)}</span>
                <span className="agenda-end">{thaiDateLabel(d.date, { year: false })}</span>
              </span>
              <span className="min-w-0 flex-1 space-y-2.5">
                {d.items.map((it) => (
                  <span key={`${it.type}-${it.schedule_id}`} className="block">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="num font-semibold">{it.start_time}–{it.end_time}</span>
                      <SubjectBadge name={it.subject_name} color={it.subject_color} size="sm" />
                      {it.type !== 'class' && <Pill tone={it.type === 'trial' ? 'teal' : 'amber'} size="sm">{it.type === 'trial' ? 'ทดลองเรียน' : 'เรียนชดเชย'}</Pill>}
                    </span>
                    <span className="agenda-meta">
                      {[it.type === 'class' ? `${it.students.length} คน` : studentNames(it), it.room_name, sessionText(it), it.branch_name].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                ))}
              </span>
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
