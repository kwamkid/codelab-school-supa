// app/api/push/subscribe/route.ts — one row per device (unique endpoint), owned by the signed-in admin.
// Only office roles (super_admin / branch_admin) get chat + trial pushes; teachers may subscribe but
// nothing is sent to them yet.
import { NextRequest, NextResponse } from 'next/server'
import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  const body = await request.json().catch(() => null)
  const endpoint: string | undefined = body?.endpoint
  const p256dh: string | undefined = body?.keys?.p256dh
  const key: string | undefined = body?.keys?.auth
  if (!endpoint || !/^https:\/\//.test(endpoint) || !p256dh || !key) {
    return NextResponse.json({ error: 'ข้อมูลอุปกรณ์ไม่ครบ' }, { status: 400 })
  }
  const { error } = await (createServiceClient() as any).from('push_subscriptions').upsert({
    admin_user_id: auth.adminId,
    endpoint,
    p256dh,
    auth: key,
    user_agent: request.headers.get('user-agent')?.slice(0, 500) || null,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'endpoint' })
  if (error) return NextResponse.json({ error: 'บันทึกอุปกรณ์ไม่สำเร็จ' }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status })
  const body = await request.json().catch(() => null)
  if (!body?.endpoint) return NextResponse.json({ error: 'endpoint is required' }, { status: 400 })
  await (createServiceClient() as any).from('push_subscriptions').delete()
    .eq('endpoint', body.endpoint).eq('admin_user_id', auth.adminId)
  return NextResponse.json({ ok: true })
}
