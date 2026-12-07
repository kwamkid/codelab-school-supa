// app/api/admin/vex/trips/route.ts
// GET  → overseas trips with registration/payment counts  (?count=pending → { pending } for the sidebar badge · ?seasons=1 → VEX seasons)
// POST → create a trip (+ hotels/room types/transfers)

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/vex/api'
import { createTrip, listSeasons, listTrips, pendingSlipCount } from '@/lib/vex/trips'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })
  try {
    const q = new URL(request.url).searchParams
    if (q.get('count') === 'pending') return NextResponse.json({ pending: await pendingSlipCount() })
    if (q.get('seasons')) return NextResponse.json({ seasons: await listSeasons() })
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
