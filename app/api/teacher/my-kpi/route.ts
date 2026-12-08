// app/api/teacher/my-kpi/route.ts
// GET ?month=YYYY-MM[&teacherId=] → the signed-in teacher's own row of
// (super_admin may pass teacherId to view any teacher)
// get_teacher_monthly_report (same numbers the executive report shows).
// row = null when the teacher taught nothing that month.

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { resolveViewTeacherId } from '@/lib/server/teacher-self'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const me = await resolveViewTeacherId(request, params.get('teacherId'))
  if (!me.teacherId) return NextResponse.json({ error: me.error }, { status: me.status || 400 })

  const month = params.get('month')
  if (month && !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'month ต้องเป็นรูปแบบ YYYY-MM' }, { status: 400 })
  }

  const svc = createServiceClient() as any
  const { data, error } = await svc.rpc('get_teacher_monthly_report', {
    p_month: month ? `${month}-01` : null,
    p_branch_id: null,
  })
  if (error) {
    console.error('[teacher/my-kpi] error:', error)
    return NextResponse.json({ error: 'โหลดข้อมูลไม่สำเร็จ' }, { status: 500 })
  }

  const row = (data?.teachers || []).find((t: { id: string }) => t.id === me.teacherId) || null
  return NextResponse.json({ month: data?.month, partial: !!data?.partial, cutoff: data?.cutoff, row })
}
