// app/api/admin/reports/chat-admins/route.ts
// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD[&channel=line|facebook]            → admin performance report
// GET ...&list=missed[&owner=<admin id>|none]                          → missed questions (newest first)
// super_admin only. Definitions live in SQL chat_reply_turns (migration 20261208_chat_admin_performance).

import { NextRequest, NextResponse } from 'next/server'
import { requireSuperAdmin, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const YMD = /^\d{4}-\d{2}-\d{2}$/
const CHANNELS = new Set(['line', 'facebook'])
const UUID = /^[0-9a-f-]{36}$/i

export async function GET(request: NextRequest) {
  const auth = await requireSuperAdmin(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const q = request.nextUrl.searchParams
  const from = q.get('from') || ''
  const to = q.get('to') || ''
  if (!YMD.test(from) || !YMD.test(to) || from > to) {
    return NextResponse.json({ error: 'ช่วงวันที่ไม่ถูกต้อง' }, { status: 400 })
  }
  const channel = q.get('channel')
  const channels = channel && CHANNELS.has(channel) ? [channel] : null

  try {
    const supabase = createServiceClient() as any
    if (q.get('list') === 'missed') {
      const owner = q.get('owner')
      const { data, error } = await supabase.rpc('get_chat_missed_turns', {
        p_from: from, p_to: to, p_channels: channels,
        p_owner: owner === 'none' || (owner && UUID.test(owner)) ? owner : null,
        p_limit: 300,
      })
      if (error) throw error
      return NextResponse.json({ rows: data || [] })
    }
    const { data, error } = await supabase.rpc('get_chat_admin_report', { p_from: from, p_to: to, p_channels: channels })
    if (error) throw error
    return NextResponse.json({ ...data, generatedAt: new Date().toISOString() })
  } catch (e) {
    console.error('[reports/chat-admins] error:', e)
    return NextResponse.json({ error: 'โหลดข้อมูลไม่สำเร็จ' }, { status: 500 })
  }
}
