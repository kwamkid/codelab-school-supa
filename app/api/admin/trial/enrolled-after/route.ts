// app/api/admin/trial/enrolled-after/route.ts
//
// GET → { matches: { [bookingId]: EnrolledCourse[] } } for bookings still at
// 'completed' whose family enrolled in a course after the trial (RPC
// get_trial_enrolled_after). The trial list shows them so an admin confirms
// the move to ลงทะเบียนแล้ว — nothing changes on its own.
// Admins only (teachers 403); branch admins see their branches only.

import { NextRequest, NextResponse } from 'next/server'
import { requireStaffScope, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const s = await requireStaffScope(bearer(request.headers.get('authorization')), { cache: true })
  if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status })
  if (s.role === 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const supabase = createServiceClient() as any
  const { data, error } = await supabase.rpc('get_trial_enrolled_after', { p_branch_ids: s.branchIds ?? null })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const matches: Record<string, unknown[]> = {}
  for (const r of (data || []) as { booking_id: string; courses: unknown[] }[]) matches[r.booking_id] = r.courses
  return NextResponse.json({ matches })
}
