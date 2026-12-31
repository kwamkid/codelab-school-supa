// app/api/student/vex/builds/route.ts — GET my models · POST { name, data, thumb } → { id }. Only the student's own.

import { NextResponse } from 'next/server'
import { asStudent } from '@/lib/server/student-session'
import { BUILD_LIST_COLUMNS, buildsTable, newBuild } from '@/lib/server/vex-parts'

export const dynamic = 'force-dynamic'

const MAX_MODELS = 50

export const GET = (request: Request) => asStudent(request, async (me) => {
  const { data, error } = await buildsTable().select(BUILD_LIST_COLUMNS).eq('student_id', me.id).order('updated_at', { ascending: false }).limit(MAX_MODELS)
  if (error) throw new Error(error.message)
  return NextResponse.json({ builds: (data || []).map((b: any) => ({ ...b, canEdit: true })) })
})

export const POST = (request: Request) => asStudent(request, async (me) => {
  const row = newBuild(await request.json())
  const { count, error: countError } = await buildsTable().select('id', { count: 'exact', head: true }).eq('student_id', me.id)
  if (countError) throw new Error(countError.message)
  if ((count ?? 0) >= MAX_MODELS) return NextResponse.json({ error: `เก็บได้ ${MAX_MODELS} โมเดล ลบอันเก่าก่อนนะ` }, { status: 400 })
  const { data, error } = await buildsTable().insert({ ...row, student_id: me.id, created_by_name: me.name }).select('id').single()
  if (error) throw new Error(error.message)
  return NextResponse.json({ id: data.id })
})
