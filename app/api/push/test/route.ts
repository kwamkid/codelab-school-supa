// app/api/push/test/route.ts — send a test notification to every device of the signed-in admin
import { NextRequest, NextResponse } from 'next/server'
import { requireStaff, bearer } from '@/lib/server/admin-auth'
import { sendPushToAdmins } from '@/lib/server/push'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await requireStaff(bearer(request.headers.get('authorization')))
  if (!auth.ok || !auth.adminId) return NextResponse.json({ error: auth.ok ? 'Forbidden' : auth.error }, { status: auth.ok ? 403 : auth.status })
  await sendPushToAdmins([auth.adminId], {
    title: '🔔 ทดสอบการแจ้งเตือน',
    body: 'เครื่องนี้รับแจ้งเตือนจาก CodeLab ได้แล้ว',
    url: '/dashboard',
    tag: 'push-test',
  })
  return NextResponse.json({ ok: true })
}
