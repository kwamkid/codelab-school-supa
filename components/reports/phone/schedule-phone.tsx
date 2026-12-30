'use client'

// components/reports/phone/schedule-phone.tsx — /reports/schedule on phones: week stepper, one chip per day,
// the picked day as an agenda (desktop = time × day grid). Data stays in the page.

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Pill } from '@/components/ui/pill'
import { bangkokToday, thaiWeekdayDateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ReportLoading } from './report-blocks'

export interface SchedulePhoneItem {
  id: string
  type?: 'class' | 'makeup' | 'trial'
  start_time: string
  end_time: string
  teacher_nickname: string
  subject_name: string
  students: { nickname: string; name: string }[]
}

export function SchedulePhone({ loading, weekLabel, isCurrentWeek, onWeek, onToday, days }: {
  loading: boolean
  weekLabel: string
  isCurrentWeek: boolean
  /** -1 = previous week, 1 = next */
  onWeek: (step: 1 | -1) => void
  onToday: () => void
  /** 7 days in week order; items sorted by time */
  days: { date: string; items: SchedulePhoneItem[] }[]
}) {
  const [picked, setPicked] = useState(bangkokToday)
  const chipRef = useRef<HTMLButtonElement>(null)
  // another week keeps the same weekday
  const weekday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay()
  const day = days.find((d) => d.date === picked) ?? days.find((d) => weekday(d.date) === weekday(picked)) ?? days[0]

  useEffect(() => { chipRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [day.date])

  return (
    <div className="space-y-3">
      <div className="day-stepper">
        {!isCurrentWeek && <button type="button" className="day-stepper-btn day-stepper-today" onClick={() => { setPicked(bangkokToday()); onToday() }}>สัปดาห์นี้</button>}
        <button type="button" className="day-stepper-btn day-stepper-arrow" aria-label="สัปดาห์ก่อน" onClick={() => onWeek(-1)}><ChevronLeft className="size-5" /></button>
        <span className="day-stepper-date flex items-center justify-center truncate px-1">{weekLabel}</span>
        <button type="button" className="day-stepper-btn day-stepper-arrow" aria-label="สัปดาห์ถัดไป" onClick={() => onWeek(1)}><ChevronRight className="size-5" /></button>
      </div>

      <div className="app-chips" role="group" aria-label="เลือกวัน">
        {days.map((d) => (
          <button key={d.date} ref={d.date === day.date ? chipRef : undefined} type="button" aria-pressed={d.date === day.date} onClick={() => setPicked(d.date)} className="app-chip m-pressable">
            {thaiWeekdayDateLabel(d.date)} {!loading && <span className="num opacity-80">{d.items.length}</span>}
          </button>
        ))}
      </div>

      {loading && days.every((d) => d.items.length === 0) ? <ReportLoading /> : day.items.length === 0 ? (
        <p className="soft-card soft-card-note">ไม่มีคลาสเรียนในวันที่เลือก</p>
      ) : (
        <div className={cn('soft-card', loading && 'opacity-60')}>
          {day.items.map((c) => (
            <div key={`${c.type}-${c.id}`} className="agenda-row">
              <div className="agenda-main">
                <span className="agenda-time">
                  <span className="agenda-start num">{c.start_time.slice(0, 5)}</span>
                  <span className="agenda-end num">{c.end_time.slice(0, 5)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold">{c.subject_name || '-'}</span>
                    {c.type === 'makeup' && <Pill tone="violet" size="sm">เรียนชดเชย</Pill>}
                    {c.type === 'trial' && <Pill tone="orange" size="sm">ทดลองเรียน</Pill>}
                  </span>
                  <span className="agenda-meta">
                    {c.teacher_nickname && `ครู${c.teacher_nickname.replace(/^ครู/, '')}`}
                    {c.students.length > 0 && <> · <span className="num">{c.students.length}</span> คน</>}
                  </span>
                  {c.students.length > 0 && <span className="mt-0.5 block break-words text-sm text-muted-foreground">{c.students.map((s) => s.nickname || s.name).join(', ')}</span>}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
