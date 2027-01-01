// app/api/student/ticket/route.ts — POST { code, pin } from the sign-in page of VEX Builder (repo vex-builder, a system of its own)
// → { ticket }: a signed note good for one minute, "this is our student". Same check and same counting of wrong tries as /3d.
// The browser asks here itself, so code + PIN never reach the other system and every child is counted by their own address.

import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { signInStudent } from '@/lib/server/student-session'

export const dynamic = 'force-dynamic'

const MAY_ASK = ['https://vexbuilder.codelabthailand.com', ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3005'])]
const LIVES_S = 60

function cors(request: Request): Record<string, string> {
  const from = request.headers.get('origin') ?? ''
  return MAY_ASK.includes(from) ? { 'Access-Control-Allow-Origin': from, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : { Vary: 'Origin' }
}

export const OPTIONS = (request: Request) => new NextResponse(null, { status: 204, headers: cors(request) })

export async function POST(request: Request) {
  const say = (body: object, status = 200) => NextResponse.json(body, { status, headers: { ...cors(request), 'Cache-Control': 'no-store' } })
  const secret = process.env.STUDENT_TICKET_SECRET
  if (!secret) return say({ error: 'ยังไม่เปิดให้นักเรียนเข้า' }, 503)
  try {
    const sent = await request.json().catch(() => ({}))
    const r = await signInStudent(request, String(sent?.code ?? ''), String(sent?.pin ?? ''))
    if ('error' in r) return say({ error: r.error }, r.status)
    // Only the nickname goes over. Read by lib/rooms/sign.ts over there: base64url(JSON).base64url(HMAC-SHA256)
    const note = { kind: 'student', id: r.user.id, name: r.user.name.trim().split(/\s+/)[0], exp: Math.floor(Date.now() / 1000) + LIVES_S }
    const body = Buffer.from(JSON.stringify(note)).toString('base64url')
    return say({ ticket: `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}` })
  } catch (e) {
    console.error('[student/ticket]', e)
    return say({ error: 'เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง' }, 500)
  }
}
