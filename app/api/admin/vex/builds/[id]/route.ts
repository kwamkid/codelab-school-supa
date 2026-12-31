// app/api/admin/vex/builds/[id]/route.ts
// GET one saved model · PATCH { name?, data? } · DELETE — changes: its owner, or any admin (teachers only their own)

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { buildPatch, buildsTable } from '@/lib/server/vex-parts'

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
    const { error } = await buildsTable().update(buildPatch(await request.json())).eq('id', id)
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
