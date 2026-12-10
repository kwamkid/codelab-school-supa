// app/api/admin/vex/trips/[id]/route.ts
// GET    → trip config + every registration (travellers, passports, payments with signed slip URLs)
// PUT    → update trip config (hotels/room types/transfers synced by id)
// PATCH  → admin edits one registration { registrationId, adjustments?, admin_note?, roomNotes? } (re-priced)
//          or { registrationId, approve: true|false } → open/close payment for the family
// DELETE → delete the trip and everything under it (super_admin only)

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/vex/api'
import { approveTripRegistration, deleteTrip, getTripAdmin, updateRegistrationAdmin, updateTrip } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(request: Request, ctx: Ctx) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  const { id } = await ctx.params
  try {
    const data = await getTripAdmin(id)
    if (!data) return NextResponse.json({ error: 'ไม่พบทริป' }, { status: 404 })
    return NextResponse.json(data)
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(request: Request, ctx: Ctx) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  const { id } = await ctx.params
  try {
    await updateTrip(id, await request.json())
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  await ctx.params
  try {
    const body = await request.json()
    if (!body.registrationId) return NextResponse.json({ error: 'missing registrationId' }, { status: 400 })
    if (typeof body.approve === 'boolean') await approveTripRegistration(String(body.registrationId), body.approve, admin.name || 'แอดมิน')
    else await updateRegistrationAdmin(String(body.registrationId), body, admin.name || 'แอดมิน')
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  if (admin.role !== 'super_admin') return NextResponse.json({ error: 'ลบทริปได้เฉพาะ Super Admin' }, { status: 403 })
  const { id } = await ctx.params
  try {
    await deleteTrip(id)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
