// app/api/liff/trial-booking/route.ts
// Public online trial booking (LIFF). The writer lives in lib/server/trial-booking.ts
// (shared with the admin test page /api/admin/trial/test).

import { NextRequest, NextResponse } from 'next/server'
import { createOnlineTrialBooking, type TrialBookingRequest } from '@/lib/server/trial-booking'

// Force dynamic rendering
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body: TrialBookingRequest = await request.json()
    const { bookingId } = await createOnlineTrialBooking(body)
    return NextResponse.json({ success: true, bookingId, message: 'บันทึกการจองทดลองเรียนสำเร็จ' })
  } catch (error: any) {
    if (error?.status === 400) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error('Error creating trial booking:', error)

    // Handle specific errors
    if (error?.message?.includes('already exists')) {
      return NextResponse.json({ error: 'มีการจองด้วยเบอร์โทรนี้แล้ว' }, { status: 400 })
    }

    return NextResponse.json(
      {
        error: 'เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองใหม่',
        details: process.env.NODE_ENV === 'development' ? error?.message : undefined,
      },
      { status: 500 }
    )
  }
}

// Handle other methods
export async function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 })
}
