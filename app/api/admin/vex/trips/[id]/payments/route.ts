// app/api/admin/vex/trips/[id]/payments/route.ts
// PATCH → { paymentId, status: confirmed|rejected|pending, note? }  review a parent's slip (confirm issues its paper)
// Refunds: POST /api/admin/billing/refunds

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/vex/api'
import { reviewPayment } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  try {
    const body = await request.json()
    if (!body.paymentId || !['confirmed', 'rejected', 'pending'].includes(body.status)) {
      return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 })
    }
    return NextResponse.json(await reviewPayment(body.paymentId, body.status, { id: admin.adminId!, name: admin.name || 'แอดมิน' }, body.note ?? null))
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: e?.status || 500 })
  }
}
