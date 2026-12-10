// app/api/admin/vex/trips/[id]/registrations/[regId]/route.ts
// Staff edit one family's trip answer on their behalf (owner 2026-12-10): the same parent TripForm
// (admin page /vexteam/trips/[id]/edit/[regId]) with actor = TripAdminActor — no deadline/approval lock.
//   POST { action: data | save | cancel } → same payload as /api/liff/trip

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/vex/api'
import { cancelTripRegistration, getTripForParent, saveTripRegistration, type TripAdminActor } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string; regId: string }> }

export async function POST(request: Request, ctx: Ctx) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ success: false, error: admin.error }, { status: admin.status })
  const { id, regId } = await ctx.params
  const actor: TripAdminActor = { adminForRegistration: regId, adminName: admin.name || 'แอดมิน' }
  try {
    const body = await request.json()
    const action = (body.action as string) || 'data'
    let data
    if (action === 'data') data = await getTripForParent(actor, id)
    else if (action === 'save') data = await saveTripRegistration(actor, id, body.registration || {})
    else if (action === 'cancel') data = await cancelTripRegistration(actor, id)
    else return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 })
    return NextResponse.json({ success: true, ...data })
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e?.message || 'failed' }, { status: e?.status || 400 })
  }
}
