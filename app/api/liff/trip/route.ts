// app/api/liff/trip/route.ts
// Overseas trip form in the parent LIFF app (/liff/trip/<id>) — one route, action-based like /api/liff/team
//   data   → trip config + family kids + my registration + balance
//   save   → upsert my registration (travellers + passports + options), blocked after the deadline
//   cancel → mark my registration cancelled (before the deadline)
//   slip   → send a transfer slip (JPEG data URL) — allowed any time after registering
// Identity = verified LINE ID token (resolveLiffUser), family via getViewerContext (co-parents included).

import { NextRequest, NextResponse } from 'next/server'
import { resolveLiffUser } from '@/lib/line/verify-liff-token'
import { addTripSlip, cancelTripRegistration, getTripForParent, saveTripRegistration } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const user = await resolveLiffUser(request, body)
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    const tripId = String(body.tripId || '')
    if (!/^[0-9a-f-]{36}$/i.test(tripId)) return NextResponse.json({ success: false, error: 'ลิงก์ไม่ถูกต้อง' }, { status: 400 })

    const actor = { lineUserId: user.lineUserId }
    const action = (body.action as string) || 'data'
    let data
    if (action === 'data') data = await getTripForParent(actor, tripId)
    else if (action === 'save') data = await saveTripRegistration(actor, tripId, body.registration || {})
    else if (action === 'cancel') data = await cancelTripRegistration(actor, tripId)
    else if (action === 'slip') data = await addTripSlip(actor, tripId, { amount: body.amount, transferredAt: body.transferredAt, image: body.image })
    else return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 })

    return NextResponse.json({ success: true, ...data })
  } catch (error: any) {
    console.error('[liff/trip] Error:', error?.message)
    return NextResponse.json({ success: false, error: error?.message || 'failed' }, { status: error?.status || 400 })
  }
}
