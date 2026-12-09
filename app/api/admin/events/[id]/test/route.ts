// Admin test mode of the parent event registration form (pattern: lib/server/form-test.ts).
//   POST   { registration } → same writer as /api/events/register, saved as is_test (no seat, no FB, no LINE)
//   DELETE → remove every test registration of this event

import { NextResponse } from 'next/server'
import { requireFormTester } from '@/lib/server/form-test'
import { clearEventTestData, registerForEvent } from '@/lib/server/event-registration'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: Request, ctx: Ctx) {
  const t = await requireFormTester(request)
  if (!t.actor) return NextResponse.json({ success: false, error: t.error }, { status: t.status })
  const { id } = await ctx.params
  try {
    const body = await request.json()
    const registration = { ...(body.registration || {}), eventId: id }
    const data = await registerForEvent(registration, t.actor)
    return NextResponse.json({ success: true, ...data })
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'failed' }, { status: e?.status || 400 })
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const t = await requireFormTester(request)
  if (!t.actor) return NextResponse.json({ error: t.error }, { status: t.status })
  const { id } = await ctx.params
  try {
    return NextResponse.json({ ok: true, removed: await clearEventTestData(id) })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
