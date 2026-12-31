// app/api/admin/vex/builds/[id]/route.ts
// GET one saved model · PATCH { name?, data? } · DELETE — changes: its owner, or any admin (teachers only their own)

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { buildsTable, cleanBuildName, cleanThumb, parseBuildData } from '@/lib/server/vex-parts'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function load(request: Request, id: string, edit: boolean) {
  const staff = await requireViewer(request)
  if (!staff.ok) return { fail: NextResponse.json({ error: staff.error }, { status: staff.status }) }
  const { data: row } = /^[0-9a-f-]{36}$/i.test(id) ? await buildsTable().select('*').eq('id', id).maybeSingle() : { data: null }
  if (!row) return { fail: NextResponse.json({ error: 'ไม่พบโมเดลนี้' }, { status: 404 }) }
  const canEdit = staff.role !== 'teacher' || row.created_by === staff.adminId
  if (edit && !canEdit) return { fail: NextResponse.json({ error: 'แก้ได้เฉพาะโมเดลของตัวเอง — กด “บันทึกเป็นโมเดลใหม่” แทน' }, { status: 403 }) }
  return { row, canEdit }
}

export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params
  const r = await load(request, id, false)
  if (r.fail) return r.fail
  return NextResponse.json({ build: { ...r.row, canEdit: r.canEdit } })
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { id } = await params
  const r = await load(request, id, true)
  if (r.fail) return r.fail
  try {
    const body = await request.json()
    const patch: Record<string, unknown> = {}
    if (body?.name !== undefined) {
      patch.name = cleanBuildName(body.name)
      if (!patch.name) return NextResponse.json({ error: 'กรุณาตั้งชื่อโมเดล' }, { status: 400 })
    }
    if (body?.data !== undefined) {
      const data = parseBuildData(body.data)
      patch.data = data
      patch.updated_at = new Date().toISOString() // "last saved" on the card: a new name alone does not count
      patch.part_count = data.parts.length
      patch.thumb = cleanThumb(body.thumb)
    }
    if (!Object.keys(patch).length) return NextResponse.json({ error: 'ไม่มีข้อมูลให้แก้' }, { status: 400 })
    const { error } = await buildsTable().update(patch).eq('id', id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 400 })
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const { id } = await params
  const r = await load(request, id, true)
  if (r.fail) return r.fail
  const { error } = await buildsTable().delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
