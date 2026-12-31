// app/api/admin/vex/own-parts/route.ts — parts we made ourselves (Fusion, Onshape …), added to the VEX parts library
// POST { system, count }                              → { parts: [{ id, glb, thumb }] } addresses to send the files to; nothing saved yet
// PUT  { parts: [{ id, name, dim, sig, hex, source }] } → { parts } saved rows as catalogue parts, once the files are there

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { restSelect } from '@/lib/supabase/rest'
import { MAX_OWN_AT_ONCE, reserveOwnParts, saveOwnParts } from '@/lib/server/vex-parts'
import { PART_SYSTEMS } from '@/lib/vex/parts'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  try {
    const { system, count } = await request.json()
    if (!Object.keys(PART_SYSTEMS).includes(system) || !Number.isInteger(count) || count < 1 || count > MAX_OWN_AT_ONCE) return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 })
    return NextResponse.json({ parts: await reserveOwnParts(system, count) })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  try {
    const { parts } = await request.json()
    const me = await restSelect<{ display_name: string | null }>('admin_users', { id: `eq.${staff.adminId}`, select: 'display_name', limit: '1' })
    return NextResponse.json({ parts: await saveOwnParts(parts, { id: staff.adminId!, name: me[0]?.display_name ?? null }) })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 400 })
  }
}
