// app/api/admin/students/photo-todo/route.ts
// GET ?date=YYYY-MM-DD[&branchId=] → RPC get_students_needing_photo
//   { today: [...], total, missingIds }
// Scope: super_admin = all (or the picked branch); branch admin = clamped to
// admin_users.branch_ids; teacher = only sessions they teach (admin_users.teacher_id).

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

  const svc = createServiceClient() as any
  let teacherId: string | null = null
  if (scope.role === 'teacher') {
    const { data } = await svc.from('admin_users').select('teacher_id').eq('id', scope.adminId).maybeSingle()
    if (!data?.teacher_id) return NextResponse.json({ today: [], total: 0, missingIds: [] })
    teacherId = data.teacher_id
  }

  let branchIds: string[] | null = scope.branchIds ?? null
  if (branchId && UUID.test(branchId)) {
    if (branchIds && !branchIds.includes(branchId)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    branchIds = [branchId]
  }
  // teachers see their own sessions in any branch
  if (teacherId) branchIds = null

  const { data, error } = await svc.rpc('get_students_needing_photo', {
    p_date: date, p_branch_ids: branchIds, p_teacher_id: teacherId,
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data || { today: [], total: 0, missingIds: [] })
}
