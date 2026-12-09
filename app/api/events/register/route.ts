// Public event registration (LIFF). The writer lives in lib/server/event-registration.ts
// (shared with the admin test page /api/admin/events/[id]/test).

import { NextRequest, NextResponse } from 'next/server'
import { registerForEvent } from '@/lib/server/event-registration'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const data = await request.json()
    const { registrationId } = await registerForEvent(data)
    return NextResponse.json({ success: true, registrationId })
  } catch (error: any) {
    console.error('[API] Registration error:', error)
    return NextResponse.json({ error: error?.message || 'Failed to create registration' }, { status: error?.status || 500 })
  }
}
