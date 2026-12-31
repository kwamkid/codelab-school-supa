// app/api/admin/vex/builds/route.ts
// GET → saved 3D models, newest first (no part data) · POST { name, data } → create, returns { id }

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { restSelect } from '@/lib/supabase/rest'
import { buildsTable, cleanBuildName, cleanThumb, parseBuildData } from '@/lib/server/vex-parts'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  const { data, error } = await buildsTable()
    .select('id,name,part_count,created_by,created_by_name,updated_at,thumb,system:data->>s')
    .order('updated_at', { ascending: false })
    .limit(120)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const all = staff.role !== 'teacher'
  return NextResponse.json({ builds: (data || []).map((b: any) => ({ ...b, canEdit: all || b.created_by === staff.adminId })) })
}

export async function POST(request: Request) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  try {
    const body = await request.json()
    const name = cleanBuildName(body?.name)
    if (!name) return NextResponse.json({ error: 'กรุณาตั้งชื่อโมเดล' }, { status: 400 })
    const data = parseBuildData(body?.data)
    const me = await restSelect<{ display_name: string | null }>('admin_users', { id: `eq.${staff.adminId}`, select: 'display_name', limit: '1' })
    const { data: row, error } = await buildsTable()
      .insert({ name, data, thumb: cleanThumb(body?.thumb), part_count: data.parts.length, created_by: staff.adminId, created_by_name: me[0]?.display_name ?? null })
      .select('id')
      .single()
    if (error) throw new Error(error.message)
    return NextResponse.json({ id: row.id })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 400 })
  }
}
