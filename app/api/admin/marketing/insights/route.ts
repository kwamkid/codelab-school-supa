// app/api/admin/marketing/insights/route.ts
// GET → parent-chat insights, each with proofs = real chat messages around an anchor
// (RPC get_chat_insights, migration 20261227_chat_insights_content_calendar; phones masked in SQL).

import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  try {
    const supabase = createServiceClient() as any
    const { data, error } = await supabase.rpc('get_chat_insights')
    if (error) throw error
    return NextResponse.json({ insights: data ?? [] })
  } catch (e) {
    console.error('[marketing/insights] error:', e)
    return NextResponse.json({ error: 'โหลดข้อมูลไม่สำเร็จ' }, { status: 500 })
  }
}
