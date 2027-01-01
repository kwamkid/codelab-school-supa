// components/liff/schedule/monthly-calendar.tsx — month grid (dot = the kid's colour) + the month's lessons.
// Tap a day = only that day; tap again = the whole month.
'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { studentDot } from '@/components/ui/student-badge'
import { LiffMore, LiffSection } from '@/components/liff/parts'
import type { ScheduleEvent } from '@/components/liff/schedule-calendar'
import { eventYmd, kidOf } from '@/components/liff/schedule/event-view'
import { SessionRow } from '@/components/liff/schedule/session-row'
import { addMonthsYm, bangkokMonth, bangkokToday, monthFull, monthYearLabel, thaiDateLabel, weekdayShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n/parent'

export default function MonthlyCalendar({ events, showKid, onOpen, onLeave }: {
  events: ScheduleEvent[]; showKid: boolean; onOpen: (e: ScheduleEvent) => void; onLeave: (e: ScheduleEvent) => void
}) {
  const today = bangkokToday()
  const [ym, setYm] = useState(bangkokMonth)
  const [picked, setPicked] = useState<string | null>(null)
  const [year, month] = ym.split('-').map(Number)

  const byDay = useMemo(() => {
    const map = new Map<string, ScheduleEvent[]>()
    for (const e of events) {
      const d = eventYmd(e)
      if (d.startsWith(ym)) map.set(d, [...(map.get(d) ?? []), e])
    }
    return map
  }, [events, ym])

  const cells: (string | null)[] = [
    ...Array<null>(new Date(year, month - 1, 1).getDay()).fill(null),
    ...Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`),
  ]
  const kids = Array.from(new Set(events.map(kidOf)))
  const move = (n: number) => { setYm(addMonthsYm(ym, n)); setPicked(null) }

  const list = Array.from(byDay.entries()).sort(([a], [b]) => a.localeCompare(b)).flatMap(([, v]) => v)
  const inDay = picked ? byDay.get(picked) ?? [] : []
  const coming = list.filter((e) => eventYmd(e) >= today)
  const passed = list.filter((e) => eventYmd(e) < today)
  const row = (e: ScheduleEvent) => <SessionRow key={e.id} event={e} showKid={showKid} onOpen={onOpen} onLeave={onLeave} />

  return (
    <>
      <div className="soft-card px-2.5 pb-3 pt-2">
        <div className="flex items-center gap-1 pl-1.5">
          <h2 className="min-w-0 flex-1 text-lg font-bold">{monthYearLabel(ym)}</h2>
          {ym !== bangkokMonth() && <Button variant="ghost" onClick={() => { setYm(bangkokMonth()); setPicked(null) }}>{tr('เดือนนี้')}</Button>}
          <Button size="icon" variant="ghost" onClick={() => move(-1)} aria-label={tr('เดือนก่อน')}><ChevronLeft className="size-5" /></Button>
          <Button size="icon" variant="ghost" onClick={() => move(1)} aria-label={tr('เดือนถัดไป')}><ChevronRight className="size-5" /></Button>
        </div>
        <div className="grid grid-cols-7 text-center text-sm leading-6 text-muted-foreground" aria-hidden>
          {[0, 1, 2, 3, 4, 5, 6].map((d) => <span key={d}>{weekdayShort(d).replace(/^周|\.$/g, '')}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {cells.map((d, i) => {
            if (!d) return <span key={i} />
            const dayEvents = byDay.get(d) ?? []
            const dots = Array.from(new Set(dayEvents.map(kidOf)))
            return (
              <button
                key={d}
                type="button"
                disabled={!dayEvents.length}
                aria-label={`${thaiDateLabel(d)}${dayEvents.length ? tr(' มี {0} คาบ', dayEvents.length) : ''}`}
                aria-pressed={picked === d}
                data-has={dayEvents.length > 0}
                data-today={d === today}
                data-past={d < today}
                onClick={() => setPicked(picked === d ? null : d)}
                className="month-day press-flat"
              >
                <span className="leading-5">{+d.slice(8)}</span>
                <span className="mt-0.5 flex h-1.5 gap-0.5">{dots.map((k) => <span key={k} className={cn('month-dot', studentDot(k))} />)}</span>
              </button>
            )
          })}
        </div>
        {kids.length > 1 && (
          <div className="flex flex-wrap gap-x-4 px-1.5 pt-2 text-muted-foreground">
            {kids.map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span className={cn('month-dot size-2', studentDot(k))} />{k}</span>)}
          </div>
        )}
      </div>

      {picked ? (
        <LiffSection title={tr('วันที่ {0}', thaiDateLabel(picked))} action={<LiffMore onClick={() => setPicked(null)}>{tr('ดูทั้งเดือน')}</LiffMore>}>
          <div className="soft-card">{inDay.map(row)}</div>
        </LiffSection>
      ) : (
        <LiffSection title={ym === bangkokMonth() ? tr('คาบเรียนเดือนนี้') : tr('คาบเรียน{0}', monthFull(month - 1))}>
          {coming.length > 0 && <div className="soft-card">{coming.map(row)}</div>}
          {!list.length && <p className="soft-card soft-card-note">{tr('ไม่มีคาบเรียนในเดือนนี้')}</p>}
          {passed.length > 0 && (
            <details className="soft-card group" open={!coming.length}>
              <summary className="soft-row cursor-pointer select-none">
                <span className="flex-1 font-semibold">{tr('คาบที่ผ่านมา {0} คาบ', passed.length)}</span>
                <ChevronRight className="soft-row-chevron transition-transform group-open:rotate-90" />
              </summary>
              <div className="border-t border-border">{passed.map(row)}</div>
            </details>
          )}
        </LiffSection>
      )}
    </>
  )
}
