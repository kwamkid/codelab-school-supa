// app/api/liff/vex-builder/route.ts — parent app: { action: 'data' } → kids who may use the 3D builder ·
// { action: 'pin', studentId, pin } → set or replace the PIN

import { NextRequest, NextResponse } from 'next/server'
import { resolveLiffUser } from '@/lib/line/verify-liff-token'
import { getBuilderKids, setBuilderPin } from '@/lib/supabase/services/liff-vex-builder'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const user = await resolveLiffUser(request, body)
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    if (body.action === 'pin') {
      const error = await setBuilderPin(user.lineUserId, String(body.studentId ?? ''), String(body.pin ?? ''))
      if (error) return NextResponse.json({ success: false, error }, { status: 400 })
    }
    return NextResponse.json({ success: true, kids: await getBuilderKids(user.lineUserId) })
  } catch (error) {
    console.error('[liff/vex-builder]', error)
    return NextResponse.json({ success: false, error: 'ทำรายการไม่สำเร็จ ลองอีกครั้ง' }, { status: 500 })
  }
}
