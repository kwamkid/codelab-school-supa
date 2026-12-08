// lib/teacher-kpi.ts
// One definition of the teacher KPI numbers + grade, shared by the executive
// report (/reports/teacher-monthly) and the teacher's own home (/teacher).
// Data = RPC get_teacher_monthly_report (auto makeup/LIFF-leave rows excluded).

import { thaiDateLabel } from '@/lib/format'
import type { PillTone } from '@/components/ui/pill'

export interface SessionRef {
  date: string
  label: string
  no: number
  /** who checked it for the teacher (only in otherCheckedList) */
  by?: string | null
}

export interface TeacherRow {
  id: string
  nickname: string
  name: string
  isActive: boolean
  sessions: number
  checked: number
  selfChecked: number
  otherChecked: number
  unknownChecked: number
  fbSessions: number
  photoSessions: number
  attended: number
  fbStudents: number
  makeupTotal: number
  makeupChecked: number
  trialTotal: number
  trialChecked: number
  uncheckedList: SessionRef[]
  otherCheckedList: SessionRef[]
  noFbList: SessionRef[]
}

/** 'YYYY-MM-DD' → '6 ส.ค.' */
export const dayLabel = (d: string) => thaiDateLabel(d, { year: false })

export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)

/** Grade = sessions with Teacher Feedback ÷ sessions taught */
export function grade(row: Pick<TeacherRow, 'sessions' | 'fbSessions'>) {
  if (row.sessions === 0) return null
  const rate = pct(row.fbSessions, row.sessions)
  if (rate >= 80) return { tone: 'emerald' as PillTone, label: 'ดีเยี่ยม', cls: 'bg-emerald-100 text-emerald-700' }
  if (rate >= 50) return { tone: 'blue' as PillTone, label: 'ดี', cls: 'bg-blue-100 text-blue-700' }
  if (rate >= 20) return { tone: 'amber' as PillTone, label: 'พอใช้', cls: 'bg-amber-100 text-amber-700' }
  if (rate > 0) return { tone: 'orange' as PillTone, label: 'ต้องปรับปรุง', cls: 'bg-orange-100 text-orange-700' }
  return { tone: 'red' as PillTone, label: 'ยังไม่ส่งเลย', cls: 'bg-red-100 text-red-700' }
}

export type AdviceTone = 'bad' | 'warn' | 'good'

export interface Advice {
  tone: AdviceTone
  text: string
  /** sessions to fix — the teacher page lets them jump to that day */
  sessions?: SessionRef[]
}

/** What the teacher should fix this month, worst first. Empty input → []. */
export function teacherAdvice(r: TeacherRow): Advice[] {
  const out: Advice[] = []
  if (r.uncheckedList.length) {
    out.push({ tone: 'bad', text: `ยังไม่เช็คชื่อ ${r.uncheckedList.length} คาบ — ผู้ปกครองไม่เห็นว่าลูกมาเรียน และระบบสร้างชดเชยให้เด็กที่ขาดไม่ได้`, sessions: r.uncheckedList })
  }
  if (r.noFbList.length) {
    out.push({ tone: 'warn', text: `เช็คชื่อแล้วแต่ยังไม่เขียน Feedback ${r.noFbList.length} คาบ`, sessions: r.noFbList })
  }
  if (r.attended > 0 && pct(r.fbStudents, r.attended) < 50) {
    out.push({ tone: 'warn', text: `Feedback ถึงเด็กแค่ ${pct(r.fbStudents, r.attended)}% ของเด็กที่มาเรียน (${r.fbStudents}/${r.attended} คน) — ควรเขียนให้ครบทุกคนที่มา` })
  }
  if (r.otherCheckedList.length) {
    out.push({ tone: 'warn', text: `มีคนอื่นเช็คชื่อแทน ${r.otherCheckedList.length} คาบ — ควรเช็คเองหลังจบคาบ`, sessions: r.otherCheckedList })
  }
  const mk = r.makeupTotal - r.makeupChecked
  if (mk > 0) out.push({ tone: 'warn', text: `เรียนชดเชยที่ยังไม่บันทึกว่ามาหรือไม่มา ${mk} ครั้ง` })
  const tr = r.trialTotal - r.trialChecked
  if (tr > 0) out.push({ tone: 'warn', text: `ทดลองเรียนที่ยังไม่บันทึกว่ามาหรือไม่มา ${tr} ครั้ง` })
  if (r.sessions > 0 && r.photoSessions === 0) {
    out.push({ tone: 'warn', text: 'ยังไม่มีรูปประกอบ Feedback เลย — รูปช่วยให้ผู้ปกครองเห็นงานของลูกชัดขึ้น' })
  }
  if (!out.length && r.sessions > 0) {
    out.push({ tone: 'good', text: 'เยี่ยมมาก! เช็คชื่อและส่ง Feedback ครบทุกคาบ' })
  }
  return out
}
