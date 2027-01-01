// lib/server/student-session.ts — students of VEX Builder (a system of its own): who may use it, their PINs, and the check of student code + PIN
// for the note it lets them in with (/api/student/ticket). Tables and counting of wrong tries: migration 20270101_vex_student_login.

import crypto from 'crypto'
import { PIN_LENGTH, cleanPin, makePin } from '@/lib/vex/pin'
import { vexDb } from '@/lib/vex/supabase'

export interface StudentUser {
  id: string
  name: string
  code: string
}

function hmac(text: string): string {
  const key = process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Error('Server is not configured')
  return crypto.createHmac('sha256', key).update(text).digest('base64url')
}
const same = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await vexDb().rpc(name, args)
  if (error) throw new Error(error.message)
  return data as T
}

/** Which of these children may use the builder. */
export const studentsWithBuilder = async (ids: string[]) => new Set(ids.length ? await rpc<string[]>('students_with_builder', { p_ids: ids }) : [])

/** The PIN of each of these children; whoever has none gets one now. `renew` = new ones for all of them. */
export async function studentPins(ids: string[], by: string, renew = false): Promise<Map<string, string>> {
  if (!ids.length) return new Map()
  const rows = await rpc<{ student_id: string; pin: string }[]>('student_pins', { p_ids: ids, p_pins: ids.map(() => makePin(crypto.randomInt)), p_by: by, p_renew: renew })
  return new Map(rows.map((r) => [r.student_id, r.pin]))
}

const WRONG = 'รหัสนักเรียนหรือ PIN ไม่ถูกต้อง'

/** Code + PIN → the student, or a Thai message. */
export async function signInStudent(request: Request, code: string, typed: string): Promise<{ user: StudentUser } | { error: string; status: number }> {
  const pin = cleanPin(typed)
  // "442" and "cl 0442" are the same code as "CL0442"
  const digits = code.toUpperCase().replace(/[\s-]/g, '').replace(/^CL/, '')
  if (!/^\d{1,6}$/.test(digits) || pin.length !== PIN_LENGTH) return { error: WRONG, status: 401 }
  const ip = hmac(`ip:${request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'}`)
  const r = await rpc<{ state: 'ip' | 'locked' | 'unknown' | 'check'; id?: string; pin?: string | null }>('student_login_try', { p_code: `CL${digits.padStart(4, '0')}`, p_ip: ip })
  if (r.state === 'ip' || r.state === 'locked') return { error: 'ใส่ผิดหลายครั้ง รอ 15 นาทีแล้วลองใหม่', status: 429 }
  if (r.state !== 'check') return { error: `${WRONG} ดู PIN ได้ในแอป CodeLab ของผู้ปกครอง เมนูเพิ่มเติม`, status: 401 }
  if (!r.pin || !same(pin, r.pin)) return { error: WRONG, status: 401 }
  await rpc('student_login_ok', { p_student: r.id, p_ip: ip })
  const now = await rpc<StudentUser | null>('student_session', { p_student: r.id })
  if (!now) return { error: 'ใช้ได้เฉพาะนักเรียนที่ลงคอร์ส VEX อยู่', status: 403 }
  return { user: { id: now.id, name: now.name, code: now.code } }
}
