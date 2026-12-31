// app/api/admin/vex/builds/route.ts
// GET → saved 3D models, newest first (no part data) · POST { name, data } → create, returns { id }

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { restSelect } from '@/lib/supabase/rest'
import { BUILD_LIST_COLUMNS, buildsTable, newBuild } from '@/lib/server/vex-parts'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  const { data, error } = await buildsTable()
    .select(BUILD_LIST_COLUMNS)
    .is('student_id', null) // students' own models stay out of the staff list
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
    const build = newBuild(await request.json())
    const me = await restSelect<{ display_name: string | null }>('admin_users', { id: `eq.${staff.adminId}`, select: 'display_name', limit: '1' })
    const { data: row, error } = await buildsTable()
      .insert({ ...build, created_by: staff.adminId, created_by_name: me[0]?.display_name ?? null })
      .select('id')
      .single()
    if (error) throw new Error(error.message)
    return NextResponse.json({ id: row.id })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 400 })
  }
}
