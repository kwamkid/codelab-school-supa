// app/api/student/session/route.ts — GET who is signed in · POST { code, pin } sign in · DELETE sign out

import { NextResponse } from 'next/server'
import { clearStudentCookie, readStudent, signInStudent } from '@/lib/server/student-session'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    return NextResponse.json({ student: await readStudent(request) })
  } catch (e) {
    console.error('[student/session]', e)
    return NextResponse.json({ error: 'เชื่อมต่อไม่สำเร็จ' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const r = await signInStudent(request, String(body?.code ?? ''), String(body?.pin ?? ''))
    if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status })
    const res = NextResponse.json({ student: r.user })
    r.keep(res)
    return res
  } catch (e) {
    console.error('[student/session]', e)
    return NextResponse.json({ error: 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง' }, { status: 500 })
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  clearStudentCookie(res)
  return res
}
