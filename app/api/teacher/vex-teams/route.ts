// app/api/teacher/vex-teams/route.ts
// GET [?teacherId=] → this season's VEX teams the teacher coaches (super_admin may pass any teacher).

import { NextResponse } from 'next/server'
import { resolveViewTeacherId } from '@/lib/server/teacher-self'
import { currentSeason } from '@/lib/vex/seasons'
import { vexDb } from '@/lib/vex/supabase'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const me = await resolveViewTeacherId(request, new URL(request.url).searchParams.get('teacherId'))
  if (!me.teacherId) return NextResponse.json({ error: me.error }, { status: me.status || 400 })

  const { data, error } = await vexDb()
    .from('teams')
    .select('team_number, level')
    .eq('coach_teacher_id', me.teacherId)
    .eq('season', await currentSeason())
    .order('team_number')
  if (error) {
    console.error('[teacher/vex-teams] error:', error)
    return NextResponse.json({ error: 'โหลดทีม VEX ไม่สำเร็จ' }, { status: 500 })
  }
  return NextResponse.json({ teams: data || [] })
}
