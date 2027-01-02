// lib/server/vex-builder.ts — talking to VEX Builder (repo vex-builder). It trusts short notes signed with STUDENT_TICKET_SECRET,
// written as its lib/rooms/sign.ts reads them: base64url(JSON).base64url(HMAC-SHA256).

import crypto from 'crypto'
import { VEX_BUILDER_URL } from '@/lib/vex/builder-link'

const LIVES_S = 60

/** null = the secret is not set here */
export function signNote(note: { kind: string } & Record<string, unknown>): string | null {
  const secret = process.env.STUDENT_TICKET_SECRET
  if (!secret) return null
  const body = Buffer.from(JSON.stringify({ ...note, exp: Math.floor(Date.now() / 1000) + LIVES_S })).toString('base64url')
  return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`
}

/** A note it signed. null = not from there, too old, or of another kind. */
export function readNote<T>(text: string | null | undefined, kind: string): T | null {
  const secret = process.env.STUDENT_TICKET_SECRET
  const [body, mark] = (text ?? '').split('.')
  if (!secret || !body || !mark) return null
  const ours = crypto.createHmac('sha256', secret).update(body).digest(), theirs = Buffer.from(mark, 'base64url')
  if (ours.length !== theirs.length || !crypto.timingSafeEqual(ours, theirs)) return null
  try {
    const note = JSON.parse(Buffer.from(body, 'base64url').toString())
    return note.kind === kind && note.exp > Date.now() / 1000 ? note : null
  } catch { return null }
}

/** Its list of people (GET) or a new role (PATCH), asked in the name of one of our super admins. */
export async function askPeople(by: string, change?: { id: string; role: string }): Promise<{ status: number; body: object }> {
  const note = signNote({ kind: 'people', by })
  if (!note) return { status: 503, body: { error: 'ยังไม่ได้ตั้ง STUDENT_TICKET_SECRET' } }
  const res = await fetch(`${VEX_BUILDER_URL}/api/people`, {
    method: change ? 'PATCH' : 'GET',
    headers: { Authorization: `Bearer ${note}`, 'Content-Type': 'application/json' },
    body: change && JSON.stringify(change),
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  })
  const body = await res.json().catch(() => ({}))
  // a 401 from there is about the two systems, not about the person who asks: never send them to sign in again
  return res.status === 401 ? { status: 502, body: { error: 'VEX Builder ไม่รับคำขอ ตรวจว่า STUDENT_TICKET_SECRET ตรงกันทั้งสองระบบ' } } : { status: res.status, body }
}
