// app/api/admin/makeup/test/route.ts
// Admin test mode of the parent leave-request form (pattern: lib/server/form-test.ts): the sample
// family (lib/form-test-sample.ts) virtually enrolled in real running classes.
//   POST   { action: schedule | leave-request | cancel-leave | makeup, ... } → same payloads as /api/liff/<action>
//   DELETE → remove every test leave + the sample family

import { NextResponse } from 'next/server'
import { requireFormTester } from '@/lib/server/form-test'
import {
  cancelTestLeave,
  clearLeaveTestData,
  getTestMakeupData,
  getTestScheduleEvents,
  requestTestLeave,
} from '@/lib/supabase/services/form-test-family'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const t = await requireFormTester(request)
  const actor = t.actor
  if (!actor) return NextResponse.json({ success: false, error: t.error }, { status: t.status })
  try {
    const body = await request.json()
    let data: any
    if (body.action === 'schedule') {
      const now = new Date()
      const start = body.start ? new Date(body.start) : new Date(now.getFullYear(), now.getMonth() - 3, 1)
      const end = body.end ? new Date(body.end) : new Date(now.getFullYear() + 1, 11, 31)
      data = await getTestScheduleEvents(start, end)
    } else if (body.action === 'makeup') data = await getTestMakeupData()
    else if (body.action === 'leave-request')
      data = await requestTestLeave(actor, { studentId: body.studentId, classId: body.classId, scheduleId: body.scheduleId, reason: body.reason, type: body.type })
    else if (body.action === 'cancel-leave') data = await cancelTestLeave({ makeupId: body.makeupId, studentId: body.studentId })
    else return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 })
    return NextResponse.json({ success: true, ...data })
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'failed' }, { status: e?.status || 500 })
  }
}

export async function DELETE(request: Request) {
  const t = await requireFormTester(request)
  if (!t.actor) return NextResponse.json({ error: t.error }, { status: t.status })
  try {
    return NextResponse.json({ ok: true, removed: await clearLeaveTestData() })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
