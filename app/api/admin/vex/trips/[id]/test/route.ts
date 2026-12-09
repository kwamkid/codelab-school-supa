// app/api/admin/vex/trips/[id]/test/route.ts
// Admin test mode of the parent trip form (pattern: lib/server/form-test.ts).
//   POST   → same actions as /api/liff/trip (data/save/cancel/slip) as the signed-in admin with sample kids
//   DELETE → remove every test registration of this trip

import { NextResponse } from 'next/server'
import { requireFormTester } from '@/lib/server/form-test'
import { addTripSlip, cancelTripRegistration, clearTripTestData, getTripForParent, saveTripRegistration } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: Request, ctx: Ctx) {
  const t = await requireFormTester(request)
  const actor = t.actor
  if (!actor) return NextResponse.json({ success: false, error: t.error }, { status: t.status })
  const { id } = await ctx.params
  try {
    const body = await request.json()
    const action = (body.action as string) || 'data'
    let data
    if (action === 'data') data = await getTripForParent(actor, id)
    else if (action === 'save') data = await saveTripRegistration(actor, id, body.registration || {})
    else if (action === 'cancel') data = await cancelTripRegistration(actor, id)
    else if (action === 'slip') data = await addTripSlip(actor, id, { amount: body.amount, transferredAt: body.transferredAt, image: body.image })
    else return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 })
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
    return NextResponse.json({ ok: true, removed: await clearTripTestData(id) })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
