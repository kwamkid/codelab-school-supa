// app/api/admin/students/allergy-today/route.ts
// GET ?date=YYYY-MM-DD[&branchId=][&teacherId=] → RPC get_allergy_students_on → { rows: [...] }
// Students with a real allergy who attend that day (AllergyTodayList in CareTabs: dashboard + /teacher).
// Scope: super_admin = all / picked branch / any teacher (executive view of /teacher);
// branch admin = clamped to admin_users.branch_ids; teacher = only sessions they teach.

import { NextResponse } from 'next/server'
import { requireStaffScope, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f-]{36}$/i

export async function GET(request: Request) {
  const scope = await requireStaffScope(bearer(request.headers.get('authorization')))
  if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status })

  const url = new URL(request.url)
  const date = url.searchParams.get('date') || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: 'date ไม่ถูกต้อง' }, { status: 400 })
  const branchId = url.searchParams.get('branchId')
  const askedTeacher = url.searchParams.get('teacherId')

  const svc = createServiceClient() as any
  let teacherId: string | null = null
  if (scope.role === 'teacher') {
    const { data } = await svc.from('admin_users').select('teacher_id').eq('id', scope.adminId).maybeSingle()
    if (!data?.teacher_id) return NextResponse.json({ rows: [] })
    teacherId = data.teacher_id
  } else if (askedTeacher && UUID.test(askedTeacher) && scope.role === 'super_admin') {
    teacherId = askedTeacher
  }

  let branchIds: string[] | null = scope.branchIds ?? null
  if (branchId && UUID.test(branchId)) {
    if (branchIds && !branchIds.includes(branchId)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    branchIds = [branchId]
  }
  // a teacher's own sessions count in any branch
  if (teacherId) branchIds = null

  const { data, error } = await svc.rpc('get_allergy_students_on', {
    p_date: date, p_branch_ids: branchIds, p_teacher_id: teacherId,
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ rows: data || [] })
}
