// app/api/admin/vex/practices/test/route.ts
// Admin test mode of the parent practice-request form (pattern: lib/server/form-test.ts).
//   POST   → { action: data | practice.create | practice.update | practice.delete } like /api/liff/team
//   DELETE → remove every test proposal

import { NextResponse } from 'next/server'
import { requireFormTester } from '@/lib/server/form-test'
import {
  clearPracticeTestData,
  deletePracticeTest,
  getPracticeTestData,
  proposePracticeTest,
  updatePracticeTest,
} from '@/lib/vex/practice-test'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const t = await requireFormTester(request)
  const actor = t.actor
  if (!actor) return NextResponse.json({ success: false, error: t.error }, { status: t.status })
  try {
    const body = await request.json()
    const action = (body.action as string) || 'data'
    let data: any
    if (action === 'data') data = await getPracticeTestData(actor, body.teamId)
    else if (action === 'practice.create')
      data = await proposePracticeTest(actor, { kidIds: body.kidIds, dates: body.dates, startTime: body.startTime, endTime: body.endTime, note: body.note })
    else if (action === 'practice.update')
      data = await updatePracticeTest(actor, body.practiceId, { date: body.date, startTime: body.startTime, endTime: body.endTime, note: body.note })
    else if (action === 'practice.delete') data = await deletePracticeTest(actor, body.practiceId)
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
    return NextResponse.json({ ok: true, removed: await clearPracticeTestData() })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
