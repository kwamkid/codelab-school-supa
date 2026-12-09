// Admin test mode of the parent trial booking form (pattern: lib/server/form-test.ts).
//   POST   { booking } → same writer as /api/liff/trial-booking, saved as is_test (no FB, no staff push/bell)
//   DELETE → remove every test trial booking

import { NextResponse } from 'next/server'
import { requireFormTester } from '@/lib/server/form-test'
import { clearTrialTestData, createOnlineTrialBooking } from '@/lib/server/trial-booking'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const t = await requireFormTester(request)
  if (!t.actor) return NextResponse.json({ success: false, error: t.error }, { status: t.status })
  try {
    const body = await request.json()
    const data = await createOnlineTrialBooking(body.booking || {}, t.actor)
    return NextResponse.json({ success: true, ...data })
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'failed' }, { status: e?.status || 400 })
  }
}

export async function DELETE(request: Request) {
  const t = await requireFormTester(request)
  if (!t.actor) return NextResponse.json({ error: t.error }, { status: t.status })
  try {
    return NextResponse.json({ ok: true, removed: await clearTrialTestData() })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
