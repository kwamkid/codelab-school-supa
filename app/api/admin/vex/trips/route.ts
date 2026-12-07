// app/api/admin/vex/trips/route.ts
// GET  → overseas trips with registration/payment counts  (?count=pending → { pending } for the sidebar badge)
// POST → create a trip (+ hotels/room types/transfers)

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/vex/api'
import { createTrip, listTrips, pendingSlipCount } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  try {
    if (new URL(request.url).searchParams.get('count') === 'pending') {
      return NextResponse.json({ pending: await pendingSlipCount() })
    }
    return NextResponse.json({ trips: await listTrips() })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  try {
    const body = await request.json()
    if (!body?.name?.trim()) return NextResponse.json({ error: 'กรุณาใส่ชื่อทริป' }, { status: 400 })
    const id = await createTrip(body)
    return NextResponse.json({ id })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}
