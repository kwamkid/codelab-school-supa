// app/api/admin/chat/pending-items/route.ts — "รอคำตอบจากผู้ปกครอง" checklist per chat
//
// POST  { conversationId, topic, dueDate?, sourceMessageId? } → create (open)
// PATCH { id, status: open|done|cancelled, closeNote? }        → tick / cancel / reopen
// Reads go straight through RLS (staff select). The actor's name is stamped here
// from the session, never taken from the client. The open count on
// chat_conversations is kept by a DB trigger (migration 20261207_chat_files_and_pending_items).

import { NextRequest, NextResponse } from 'next/server'
import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const STATUSES = ['open', 'done', 'cancelled'] as const

async function actorName(supabase: any, adminId: string): Promise<string | null> {
  const { data } = await supabase
    .from('admin_users')
    .select('display_name, nickname')
    .eq('id', adminId)
    .maybeSingle()
  return data?.nickname || data?.display_name || null
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  if (auth.role === 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json().catch(() => ({}))
  const conversationId = typeof body.conversationId === 'string' ? body.conversationId : ''
  const topic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 300) : ''
  const dueDate = typeof body.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) ? body.dueDate : null
  const sourceMessageId = typeof body.sourceMessageId === 'string' ? body.sourceMessageId : null
  if (!conversationId || !topic) {
    return NextResponse.json({ error: 'กรุณาระบุเรื่องที่รอคำตอบ' }, { status: 400 })
  }

  const supabase = createServiceClient() as any
  const { data, error } = await supabase
    .from('chat_pending_items')
    .insert({
      conversation_id: conversationId,
      topic,
      due_date: dueDate,
      source_message_id: sourceMessageId,
      created_by: auth.adminId,
      created_by_name: await actorName(supabase, auth.adminId!),
    })
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ item: data })
}

export async function PATCH(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  if (auth.role === 'teacher') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await request.json().catch(() => ({}))
  const id = typeof body.id === 'string' ? body.id : ''
  const status = body.status as (typeof STATUSES)[number]
  if (!id || !STATUSES.includes(status)) {
    return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 })
  }
  const closeNote = typeof body.closeNote === 'string' ? body.closeNote.trim().slice(0, 300) || null : null

  const supabase = createServiceClient() as any
  const patch =
    status === 'open'
      ? { status, closed_at: null, closed_by: null, closed_by_name: null, close_note: null }
      : {
          status,
          closed_at: new Date().toISOString(),
          closed_by: auth.adminId,
          closed_by_name: await actorName(supabase, auth.adminId!),
          close_note: closeNote,
        }

  const { data, error } = await supabase
    .from('chat_pending_items')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ item: data })
}
