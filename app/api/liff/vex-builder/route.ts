// app/api/liff/vex-builder/route.ts — parent app: { action: 'data' } → kids who may use the 3D builder, with PIN ·
// { action: 'renew', studentId } → a new PIN · { action: 'demo' } → signed files of the demo robot

import { NextRequest, NextResponse } from 'next/server'
import { resolveLiffUser } from '@/lib/line/verify-liff-token'
import { getBuilderKids, getDemoFiles, renewBuilderPin } from '@/lib/supabase/services/liff-vex-builder'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const user = await resolveLiffUser(request, body)
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    if (body.action === 'demo') {
      const demo = await getDemoFiles(user.lineUserId)
      return demo ? NextResponse.json({ success: true, ...demo }) : NextResponse.json({ success: false, error: 'ไม่พบผู้ปกครอง' }, { status: 403 })
    }
    if (body.action === 'renew' && !(await renewBuilderPin(user.lineUserId, String(body.studentId ?? '')))) {
      return NextResponse.json({ success: false, error: 'ไม่พบนักเรียนที่ลงคอร์ส VEX' }, { status: 400 })
    }
    return NextResponse.json({ success: true, kids: await getBuilderKids(user.lineUserId) })
  } catch (error) {
    console.error('[liff/vex-builder]', error)
    return NextResponse.json({ success: false, error: 'ทำรายการไม่สำเร็จ ลองอีกครั้ง' }, { status: 500 })
  }
}
