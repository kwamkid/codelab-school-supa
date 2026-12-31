// lib/server/student-session.ts — students sign in to the 3D builder with student code + PIN (tables and
// counting of wrong tries: migration 20270101_vex_student_login). Signed httpOnly cookie, checked against
// the database on every request: a new PIN, or no VEX course any more, ends it.

import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { PIN_LENGTH, cleanPin, makePin } from '@/lib/vex/pin'
import { vexDb } from '@/lib/vex/supabase'
import { refusal, type Who } from './vex-builds'

const COOKIE = 'student_session'
const MAX_AGE_S = 30 * 24 * 3600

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

const setCookie = (res: NextResponse, value: string, maxAge: number) =>
  res.cookies.set(COOKIE, value, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge })

export const clearStudentCookie = (res: NextResponse) => setCookie(res, '', 0)

const WRONG = 'รหัสนักเรียนหรือ PIN ไม่ถูกต้อง'

/** Code + PIN → the student and a cookie to set, or a Thai message. */
export async function signInStudent(request: Request, code: string, typed: string): Promise<{ user: StudentUser; keep: (res: NextResponse) => void } | { error: string; status: number }> {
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
  const now = await rpc<(StudentUser & { version: number }) | null>('student_session', { p_student: r.id })
  if (!now) return { error: 'ใช้ได้เฉพาะนักเรียนที่ลงคอร์ส VEX อยู่', status: 403 }
  const body = `${now.id}.${now.version}.${Math.floor(Date.now() / 1000) + MAX_AGE_S}`
  return { user: { id: now.id, name: now.name, code: now.code }, keep: (res) => void setCookie(res, `${body}.${hmac(`student:${body}`)}`, MAX_AGE_S) }
}

export async function readStudent(request: Request): Promise<StudentUser | null> {
  const value = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1]
  const [id, version, exp, sign] = decodeURIComponent(value ?? '').split('.')
  if (!sign || !same(sign, hmac(`student:${id}.${version}.${exp}`)) || Number(exp) < Date.now() / 1000) return null
  const now = await rpc<(StudentUser & { version: number }) | null>('student_session', { p_student: id })
  return now && String(now.version) === version ? { id: now.id, name: now.name, code: now.code } : null
}

/** Guard + error handling of every /api/student/vex/* route. */
export async function asStudent(request: Request, run: (me: StudentUser) => Promise<NextResponse>): Promise<NextResponse> {
  try {
    const me = await readStudent(request)
    if (!me) return NextResponse.json({ error: 'เข้าสู่ระบบอีกครั้ง งานที่ทำค้างไว้ยังอยู่ในเครื่องนี้' }, { status: 401 })
    return await run(me)
  } catch (e: any) {
    console.error('[student]', e)
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 400 })
  }
}

/** The same for the saved models: runs with the rules of lib/server/vex-builds.ts. */
export const asStudentBuilder = (request: Request, run: (who: Who) => Promise<object>) => asStudent(request, async (me) => {
  try {
    return NextResponse.json(await run({ kind: 'student', id: me.id, name: me.name }))
  } catch (e) {
    return refusal(e)
  }
})
