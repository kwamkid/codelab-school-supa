// components/followups/model.ts — /followups: row types, statuses, reasons and small helpers,
// shared by the desktop table (page), the phone list and the save-result dialog.

import { CalendarX2, TestTube, UserX } from 'lucide-react'
import type { KpiGradient } from '@/components/ui/kpi-card'
import type { PillTone } from '@/components/ui/pill'
import { thaiDateLabel } from '@/lib/format'

// ---------- types ----------

export type Kind = 'trial' | 'at_risk' | 'ending'
export type FollowStatus = 'contacted' | 'no_answer'
export type RowStatus = 'pending' | FollowStatus | 'renewed'

export interface Followup { status: FollowStatus; reason: string | null; note: string | null; by: string | null; at: string; episode?: string }

export interface Base {
  branchId: string
  branchName: string
  parentName: string | null
  parentPhone: string | null
  parentId?: string | null
  subject: string
  subjectColor?: string | null
  studentImage?: string | null
  teacher: string | null
  episode: string
  followup: Followup | null
  history: Followup[]
}
export interface TrialRow extends Base {
  sessionId: string; bookingId: string; studentName: string; trialDate: string; daysAgo: number
  trialCount: number; feedback: string | null; contactNote: string | null; existingCustomer: boolean
}
export interface AtRiskRow extends Base {
  enrollmentId: string; studentName: string; studentNickname: string | null; classId: string; classCode: string
  streak: number; absent: number; excused: number; lastPresent: string | null; lastChecked: string | null
}
export interface EndingRow extends Base {
  enrollmentId: string; studentName: string; studentNickname: string | null; classId: string; classCode: string
  endDate: string; daysLeft: number; sessionsLeft: number; renewedTo: { subject: string; startDate: string } | null
}
export interface Data { trial: TrialRow[]; atRisk: AtRiskRow[]; ending: EndingRow[] }

export type AnyRow = TrialRow | AtRiskRow | EndingRow

// ---------- config ----------

export const KIND_META: Record<Kind, { label: string; icon: typeof TestTube; gradient: KpiGradient; who: string; todo: string }> = {
  trial: { label: 'ทดลองเรียนแล้วหายไป', icon: TestTube, gradient: 'violet',
    who: 'มาทดลองเรียนแล้ว แต่ครอบครัวยังไม่สมัครคอร์สไหนเลย (เทียบจากเบอร์โทร)',
    todo: 'โทรชวนสมัคร' },
  at_risk: { label: 'เด็กเสี่ยงเลิกเรียน', icon: UserX, gradient: 'rose',
    who: 'เด็กที่ไม่ได้มาเรียน (ขาด / ลา / ป่วย) ติดกันหลายคาบล่าสุด',
    todo: 'โทรถามสาเหตุ' },
  ending: { label: 'จะจบคอร์ส', icon: CalendarX2, gradient: 'amber',
    who: 'คลาสจะจบเร็ว ๆ นี้ และเด็กยังไม่ได้ลงคอร์สต่อ',
    todo: 'โทรชวนลงคอร์สต่อ' },
}

export const KINDS: Kind[] = ['trial', 'at_risk', 'ending']

export const REASONS: Record<Kind, string[]> = {
  trial: ['สนใจ รอเปิดรุ่น/รอจังหวะ', 'ขอคิดก่อน', 'ราคาสูงไป', 'เวลาเรียนไม่สะดวก', 'ไกล / การเดินทาง', 'เด็กไม่ชอบ', 'เลือกที่อื่นแล้ว', 'สมัครแล้ว', 'อื่น ๆ'],
  at_risk: ['ป่วย / บาดเจ็บ', 'ติดธุระ / เดินทาง', 'เวลาเรียนไม่สะดวก', 'เด็กไม่อยากเรียน / เรียนไม่ทัน', 'ค่าใช้จ่าย', 'ย้ายบ้าน / ย้ายโรงเรียน', 'จะกลับมาเรียน', 'จะเลิกเรียน', 'อื่น ๆ'],
  ending: ['จะลงคอร์สต่อ', 'รอเปิดรุ่นถัดไป', 'ขอคิดก่อน', 'ราคา', 'เวลาเรียนไม่สะดวก', 'เด็กอยากพัก', 'จะเลิกเรียน', 'อื่น ๆ'],
}

export const STATUS_META: Record<RowStatus, { label: string; tone: PillTone }> = {
  pending: { label: 'ยังไม่ติดต่อ', tone: 'red' },
  no_answer: { label: 'ติดต่อไม่ได้', tone: 'amber' },
  contacted: { label: 'ติดต่อแล้ว', tone: 'green' },
  renewed: { label: 'ลงต่อแล้ว', tone: 'emerald' },
}

export const WINDOW_OPTIONS: Record<Kind, { value: string; label: string }[]> = {
  trial: [{ value: '30', label: 'ทดลองใน 30 วัน' }, { value: '60', label: 'ทดลองใน 60 วัน' }, { value: '120', label: 'ทดลองใน 120 วัน' }, { value: '365', label: 'ทดลองใน 1 ปี' }],
  at_risk: [{ value: '2', label: 'ขาดติดกัน 2 ครั้งขึ้นไป' }, { value: '3', label: 'ขาดติดกัน 3 ครั้งขึ้นไป' }, { value: '4', label: 'ขาดติดกัน 4 ครั้งขึ้นไป' }],
  ending: [{ value: '14', label: 'จบใน 14 วัน' }, { value: '30', label: 'จบใน 30 วัน' }, { value: '60', label: 'จบใน 60 วัน' }],
}

export const refIdOf = (kind: Kind, r: AnyRow) => (kind === 'trial' ? (r as TrialRow).sessionId : (r as AtRiskRow | EndingRow).enrollmentId)
export const nameOf = (r: AnyRow) => ('studentNickname' in r && r.studentNickname) || r.studentName

export function statusOf(kind: Kind, r: AnyRow): RowStatus {
  if (kind === 'ending' && (r as EndingRow).renewedTo) return 'renewed'
  return r.followup?.status ?? 'pending'
}

export function dateTimeLabel(iso: string) {
  const d = new Date(iso)
  const ymd = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })
  const hm = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })
  return `${thaiDateLabel(ymd)} ${hm}`
}

export function tally(kind: Kind, rows: AnyRow[]) {
  const t = { total: rows.length, pending: 0, no_answer: 0, contacted: 0, renewed: 0 }
  for (const r of rows) t[statusOf(kind, r)]++
  return t
}

/** one follow-up "round" of one person */
export const rowKey = (kind: Kind, r: AnyRow) => `${kind}:${refIdOf(kind, r)}:${r.episode}`

/** the page behind a row: the trial booking, or the class */
export const detailHref = (kind: Kind, r: AnyRow) =>
  kind === 'trial' ? `/trial/${(r as TrialRow).bookingId}` : `/classes/${(r as AtRiskRow | EndingRow).classId}`

export type BranchTally = { id: string; name: string } & Record<Kind, { total: number; pending: number }>

/** why this person is on the list, in one short line (phone card + sheet) */
export function whenLabel(kind: Kind, r: AnyRow): string {
  if (kind === 'trial') {
    const { daysAgo } = r as TrialRow
    return daysAgo === 0 ? 'ทดลองวันนี้' : `ทดลอง ${daysAgo} วันก่อน`
  }
  if (kind === 'at_risk') return `ไม่มา ${(r as AtRiskRow).streak} คาบติดกัน`
  const { daysLeft } = r as EndingRow
  return daysLeft === 0 ? 'จบวันนี้' : `จบใน ${daysLeft} วัน`
}
