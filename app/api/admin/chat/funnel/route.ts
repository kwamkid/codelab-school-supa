// app/api/admin/chat/funnel/route.ts — the admin-set part of the chat sales funnel
//
// POST { conversationId, manual: 'interested'|'not_interested'|'unreachable'|null, subjectIds?: uuid[] }
// Every other stage comes from real data (chat_funnel_rows, migration 20261207_chat_funnel).
// Writing chat_conversations fires the conversations realtime feed, so open chat
// pages refresh the stage on their own.

import { NextRequest, NextResponse } from 'next/server'
import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const MANUAL = ['interested', 'not_interested', 'unreachable'] as const
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  if (auth.role === 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json().catch(() => ({}))
  const conversationId = typeof body.conversationId === 'string' ? body.conversationId : ''
  const manual = body.manual === null ? null : MANUAL.find(m => m === body.manual)
  if (!UUID.test(conversationId) || manual === undefined) {
    return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 })
  }
  const subjectIds: string[] | undefined = Array.isArray(body.subjectIds)
    ? body.subjectIds.filter((s: unknown) => typeof s === 'string' && UUID.test(s)).slice(0, 20)
    : undefined

  const supabase = createServiceClient() as any
  const { data: me } = await supabase
    .from('admin_users')
    .select('display_name, nickname')
    .eq('id', auth.adminId)
    .maybeSingle()

  const patch: Record<string, unknown> = {
    funnel_manual: manual,
    funnel_manual_at: manual ? new Date().toISOString() : null,
    funnel_manual_by_name: manual ? me?.nickname || me?.display_name || null : null,
  }
  if (subjectIds !== undefined) patch.funnel_interest_subject_ids = subjectIds

  const { error } = await supabase.from('chat_conversations').update(patch).eq('id', conversationId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
