// app/api/vex-builder/staff/route.ts — VEX Builder's server asks "does a teacher of ours use this address?" → { coach: boolean }.
// Only with its one-minute note { kind: 'staff', email } signed with STUDENT_TICKET_SECRET; a browser never asks here (no CORS).
// A teacher = role teacher, login on AND teacher profile on: either one alone stays on after somebody has left.

import { NextRequest, NextResponse } from 'next/server'
import { bearer } from '@/lib/server/admin-auth'
import { readNote } from '@/lib/server/vex-builder'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const clean = (email: string) => email.trim().toLowerCase()

export async function POST(request: NextRequest) {
  const say = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
  const note = readNote<{ email: unknown }>(bearer(request.headers.get('authorization')), 'staff')
  if (!note || typeof note.email !== 'string') return say({ error: 'ไม่มีสิทธิ์' }, 401)
  const { data, error } = await createServiceClient()
    .from('admin_users').select('email, teachers!inner(is_active)')
    .eq('role', 'teacher').eq('is_active', true).eq('teachers.is_active', true)
  if (error) {
    console.error('[vex-builder/staff]', error.message)
    return say({ error: 'ระบบขัดข้อง' }, 500)
  }
  const asked = clean(note.email)
  return say({ coach: !!asked && (data as { email: string | null }[]).some((t) => clean(t.email ?? '') === asked) })
}
