// app/api/admin/reports/chat-funnel/route.ts
// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD → super-admin "กรวยขายจากแชท":
// chats that started in the range, how far each got (trial → enrolment → paid),
// grouped by the ad that brought them. ONE round-trip via get_chat_funnel_report
// (migration 20261207_chat_funnel).

import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const YMD = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: NextRequest) {
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const from = request.nextUrl.searchParams.get('from') || ''
  const to = request.nextUrl.searchParams.get('to') || ''
  if (!YMD.test(from) || !YMD.test(to) || from > to) {
    return NextResponse.json({ error: 'ช่วงวันที่ไม่ถูกต้อง' }, { status: 400 })
  }

  try {
    const supabase = createServiceClient() as any
    const { data, error } = await supabase.rpc('get_chat_funnel_report', { p_from: from, p_to: to })
    if (error) throw error
    return NextResponse.json({ ...data, generatedAt: new Date().toISOString() })
  } catch (e) {
    console.error('[reports/chat-funnel] error:', e)
    return NextResponse.json({ error: 'โหลดข้อมูลไม่สำเร็จ' }, { status: 500 })
  }
}
