// app/api/student/vex/builds/[id]/route.ts — GET · PATCH { name?, data? } · DELETE one of the student's own models

import { NextResponse } from 'next/server'
import { asStudent } from '@/lib/server/student-session'
import { buildPatch, buildsTable } from '@/lib/server/vex-parts'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const answer = ({ data, error }: { data: any[] | null; error: any }, body: (row: any) => object) => {
  if (error) throw new Error(error.message)
  return data?.length ? NextResponse.json(body(data[0])) : NextResponse.json({ error: 'ไม่พบโมเดลนี้' }, { status: 404 })
}
const idOf = async ({ params }: Ctx) => {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('ไม่พบโมเดลนี้')
  return id
}

export const GET = (request: Request, ctx: Ctx) => asStudent(request, async (me) =>
  answer(await buildsTable().select('id,name,data').eq('id', await idOf(ctx)).eq('student_id', me.id), (row) => ({ build: { ...row, canEdit: true } })))

export const PATCH = (request: Request, ctx: Ctx) => asStudent(request, async (me) =>
  answer(await buildsTable().update(buildPatch(await request.json())).eq('id', await idOf(ctx)).eq('student_id', me.id).select('id'), () => ({ ok: true })))

export const DELETE = (request: Request, ctx: Ctx) => asStudent(request, async (me) =>
  answer(await buildsTable().delete().eq('id', await idOf(ctx)).eq('student_id', me.id).select('id'), () => ({ ok: true })))
