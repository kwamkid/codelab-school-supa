// lib/class-move-message.ts
// LINE text to a family when classes moved because of a holiday. One message per family.
// Used by the preview in the holidays page and by the sender, so staff see the real text.

import { thaiDateLabel, thaiDateRangeLabel, thaiWeekdayDateLabel, addDaysYmd } from '@/lib/format'

export interface MoveLesson {
  student: string
  subject: string
  date: string // YYYY-MM-DD, next lesson
  startTime: string // HH:MM
  endTime: string
  endDate: string
}

export interface Closure {
  name: string
  from: string
  to: string
}

/** Holiday rows → runs of consecutive days that contain at least one of `hitDates`. */
export function closuresFor(holidays: { date: string; name: string }[], hitDates: string[]): Closure[] {
  const rows = Array.from(new Map(holidays.map((h) => [h.date, h])).values()).sort((a, b) => a.date.localeCompare(b.date))
  const runs: Closure[] = []
  for (const h of rows) {
    const last = runs[runs.length - 1]
    if (last && addDaysYmd(last.to, 1) === h.date) last.to = h.date
    else runs.push({ name: h.name, from: h.date, to: h.date })
  }
  return runs.filter((r) => hitDates.some((d) => d >= r.from && d <= r.to))
}

export function buildClassMoveMessage(closures: Closure[], lessons: MoveLesson[]): string {
  const byStudent = new Map<string, MoveLesson[]>()
  for (const l of lessons) byStudent.set(l.student, [...(byStudent.get(l.student) || []), l])

  return [
    '📅 แจ้งวันหยุดและเลื่อนคลาสเรียน',
    '',
    ...closures.map((c) => `CodeLab หยุด “${c.name}” ${thaiDateRangeLabel(c.from, c.to)}`),
    'คาบเรียนที่ตรงกับวันหยุดเลื่อนออกไป จำนวนครั้งเรียนครบเท่าเดิมค่ะ',
    ...Array.from(byStudent).flatMap(([student, list]) => [
      '',
      `👤 ${student}`,
      ...list.flatMap((l) => [
        `• ${l.subject}`,
        `   เรียนครั้งต่อไป: ${thaiWeekdayDateLabel(l.date)} เวลา ${l.startTime}–${l.endTime} น.`,
        `   เรียนครั้งสุดท้าย: ${thaiDateLabel(l.endDate)}`,
      ]),
    ]),
    '',
    'หากไม่สะดวกวันไหน พิมพ์แจ้งในแชทนี้ได้เลยค่ะ 🙏',
  ].join('\n')
}
