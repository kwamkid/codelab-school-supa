// app/api/student/ticket/route.ts — POST { code, pin } from the sign-in page of VEX Builder (repo vex-builder, a system of its own)
// → { ticket }: a signed note good for one minute, "this is our student". Wrong tries are counted in signInStudent().
// The browser asks here itself, so code + PIN never reach the other system and every child is counted by their own address.

import { NextResponse } from 'next/server'
import { signInStudent } from '@/lib/server/student-session'
import { signNote } from '@/lib/server/vex-builder'
import { VEX_BUILDER_URL } from '@/lib/vex/builder-link'

export const dynamic = 'force-dynamic'

const MAY_ASK = [VEX_BUILDER_URL, ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3005'])]

function cors(request: Request): Record<string, string> {
  const from = request.headers.get('origin') ?? ''
  return MAY_ASK.includes(from) ? { 'Access-Control-Allow-Origin': from, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : { Vary: 'Origin' }
}

export const OPTIONS = (request: Request) => new NextResponse(null, { status: 204, headers: cors(request) })

export async function POST(request: Request) {
  const say = (body: object, status = 200) => NextResponse.json(body, { status, headers: { ...cors(request), 'Cache-Control': 'no-store' } })
  if (!process.env.STUDENT_TICKET_SECRET) return say({ error: 'ยังไม่เปิดให้นักเรียนเข้า' }, 503)
  try {
    const sent = await request.json().catch(() => ({}))
    const r = await signInStudent(request, String(sent?.code ?? ''), String(sent?.pin ?? ''))
    if ('error' in r) return say({ error: r.error }, r.status)
    // Only the nickname goes over
    return say({ ticket: signNote({ kind: 'student', id: r.user.id, name: r.user.name.trim().split(/\s+/)[0] }) })
  } catch (e) {
    console.error('[student/ticket]', e)
    return say({ error: 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง' }, 500)
  }
}
