// app/api/admin/vex/own-parts/[id]/route.ts
// PATCH { name?, hidden? } — the person who imported it, or any admin. Never deleted: saved models may use it.

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { cleanBuildName, ownPartsTable } from '@/lib/server/vex-parts'
import { OWN_ID_RE } from '@/lib/vex/parts'

export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireViewer(request)
  if (!staff.ok) return NextResponse.json({ error: staff.error }, { status: staff.status })
  const { id } = await params
  const { data: row } = OWN_ID_RE.test(id) ? await ownPartsTable().select('id,created_by').eq('id', id).maybeSingle() : { data: null }
  if (!row) return NextResponse.json({ error: 'ไม่พบชิ้นส่วนนี้' }, { status: 404 })
  if (staff.role === 'teacher' && row.created_by !== staff.adminId) return NextResponse.json({ error: 'แก้ได้เฉพาะชิ้นที่ตัวเองนำเข้า' }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  const patch: { name?: string; hidden?: boolean } = {}
  if (cleanBuildName(body?.name)) patch.name = cleanBuildName(body.name)
  if (typeof body?.hidden === 'boolean') patch.hidden = body.hidden
  if (!Object.keys(patch).length) return NextResponse.json({ error: 'ไม่มีข้อมูลให้แก้' }, { status: 400 })
  const { error } = await ownPartsTable().update(patch).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
