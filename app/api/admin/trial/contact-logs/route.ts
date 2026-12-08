// app/api/admin/trial/contact-logs/route.ts — trial contact history (ติดต่อ/โน้ต)
//
// GET  ?bookingId=…  → { logs } newest first
// GET  (no params)   → { summary: { [bookingId]: { count, lastAt } } } for the list icons
// POST { bookingId, note } → add one entry; actor stamped from the session
// Admins only (teachers 403); branch admins see/write only their branches.

import { NextRequest, NextResponse } from 'next/server'
import { requireStaffScope, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

async function scope(request: NextRequest) {
  const s = await requireStaffScope(bearer(request.headers.get('authorization')), { cache: true })
  if (!s.ok) return { res: NextResponse.json({ error: s.error }, { status: s.status }) }
  if (s.role === 'teacher') return { res: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { s }
}

/** null = every branch; else the booking must be in one of them */
async function bookingAllowed(supabase: any, bookingId: string, branchIds: string[] | null) {
  if (!branchIds) return true
  const { data } = await supabase.from('trial_bookings').select('branch_id').eq('id', bookingId).maybeSingle()
  return !!data && (!data.branch_id || branchIds.includes(data.branch_id))
}

export async function GET(request: NextRequest) {
  const { s, res } = await scope(request)
  if (res) return res
  const supabase = createServiceClient() as any
  const bookingId = new URL(request.url).searchParams.get('bookingId')

  if (bookingId) {
    if (!(await bookingAllowed(supabase, bookingId, s!.branchIds ?? null))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    const { data, error } = await supabase
      .from('trial_contact_logs')
      .select('id, note, created_by_name, created_at')
      .eq('booking_id', bookingId)
      .order('created_at', { ascending: false })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ logs: data || [] })
  }

  let q = supabase.from('trial_contact_logs').select('booking_id, created_at, trial_bookings!inner(branch_id)')
  if (s!.branchIds) q = q.in('trial_bookings.branch_id', s!.branchIds)
  const { data, error } = await q.limit(10000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const summary: Record<string, { count: number; lastAt: string }> = {}
  for (const r of data || []) {
    const cur = summary[r.booking_id]
    if (!cur) summary[r.booking_id] = { count: 1, lastAt: r.created_at }
    else {
      cur.count++
      if (r.created_at > cur.lastAt) cur.lastAt = r.created_at
    }
  }
  return NextResponse.json({ summary })
}

export async function POST(request: NextRequest) {
  const { s, res } = await scope(request)
  if (res) return res
  const body = await request.json().catch(() => ({}))
  const bookingId = typeof body.bookingId === 'string' ? body.bookingId : ''
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : ''
  if (!bookingId || !note) return NextResponse.json({ error: 'กรุณากรอกบันทึก' }, { status: 400 })

  const supabase = createServiceClient() as any
  if (!(await bookingAllowed(supabase, bookingId, s!.branchIds ?? null))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { data: me } = await supabase.from('admin_users').select('display_name, nickname').eq('id', s!.adminId).maybeSingle()
  const { data, error } = await supabase
    .from('trial_contact_logs')
    .insert({ booking_id: bookingId, note, created_by: s!.adminId, created_by_name: me?.nickname || me?.display_name || null })
    .select('id, note, created_by_name, created_at')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ log: data })
}
