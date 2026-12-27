// app/api/admin/marketing/calendar/route.ts
// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD → content plan posts in range
// PATCH { id, status } → change a post's status
// Table content_plan_posts (migration 20261227_chat_insights_content_calendar), service role only.

import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { PLAN_STATUS } from '@/lib/marketing/content'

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

  const supabase = createServiceClient() as any
  const { data, error } = await supabase
    .from('content_plan_posts')
    .select('*')
    .gte('post_date', from)
    .lte('post_date', to)
    .order('post_date')
    .order('post_time')
  if (error) {
    console.error('[marketing/calendar] GET error:', error)
    return NextResponse.json({ error: 'โหลดข้อมูลไม่สำเร็จ' }, { status: 500 })
  }
  return NextResponse.json({ posts: data ?? [] })
}

export async function PATCH(request: NextRequest) {
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const body = await request.json().catch(() => ({}))
  const id = typeof body.id === 'string' ? body.id : ''
  const status = typeof body.status === 'string' ? body.status : ''
  if (!id || !(status in PLAN_STATUS)) {
    return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 })
  }

  const supabase = createServiceClient() as any
  const { error } = await supabase
    .from('content_plan_posts')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) {
    console.error('[marketing/calendar] PATCH error:', error)
    return NextResponse.json({ error: 'บันทึกไม่สำเร็จ' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
