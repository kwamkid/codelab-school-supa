// app/api/admin/vex/trips/[id]/payments/route.ts
// PATCH → { paymentId, status: confirmed|rejected|pending, note? }  review a parent's slip
// POST  → { registrationId, amount, note? }                        record a refund already transferred back

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/vex/api'
import { addRefund, reviewPayment } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  try {
    const body = await request.json()
    if (!body.paymentId || !['confirmed', 'rejected', 'pending'].includes(body.status)) {
      return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 })
    }
    await reviewPayment(body.paymentId, body.status, admin.name || 'แอดมิน', body.note ?? null)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  try {
    const body = await request.json()
    await addRefund(body.registrationId, Number(body.amount), admin.name || 'แอดมิน', body.note ?? null)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 400 })
  }
}
