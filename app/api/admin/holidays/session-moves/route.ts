// app/api/admin/holidays/session-moves/route.ts
// Sessions already booked on a holiday (super_admin + branch_admin, clamped to their branches)
//  GET  → { classes: HolidayMoveClass[] }   what would move, nothing is written
//  POST { classIds, notify } → { moved, families, recipients }   move, then tell the families on LINE
// SQL: migration 20261231_holiday_sessions

import { NextRequest, NextResponse } from 'next/server'
import { requireStaffScope, bearer, type AdminScope } from '@/lib/server/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { enqueueLineBatch } from '@/lib/supabase/services/line-queue'
import { buildClassMoveMessage, closuresFor, type Closure, type MoveLesson } from '@/lib/class-move-message'
import { addDaysYmd, bangkokToday } from '@/lib/format'

export const dynamic = 'force-dynamic'
export const maxDuration = 60 // one LINE push per recipient; what is left goes out with the hourly cron

export interface HolidayMoveClass {
  classId: string
  className: string
  subjectName: string
  branchId: string
  holidayDates: string[]
  nextDate: string
  startTime: string
  endTime: string
  newEndDate: string
  sessions: number
  blocked: string | null
  clash: boolean
  closures: Closure[]
}

async function auth(request: NextRequest) {
  const scope = await requireStaffScope(bearer(request.headers.get('authorization')))
  if (!scope.ok) return { error: NextResponse.json({ error: scope.error }, { status: scope.status }) }
  if (scope.role === 'teacher') return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return { scope }
}

async function loadMoves(scope: AdminScope): Promise<HolidayMoveClass[]> {
  const db = createServiceClient() as any
  const today = bangkokToday()
  const [moves, holidays] = await Promise.all([
    db.rpc('holiday_session_moves', { p_from: today }),
    db.from('holidays').select('name,date,type,branches').gte('date', addDaysYmd(today, -60)).order('date'),
  ])
  if (moves.error) throw moves.error
  if (holidays.error) throw holidays.error

  const byClass = new Map<string, any[]>()
  for (const m of moves.data || []) {
    if (scope.branchIds && !scope.branchIds.includes(m.branch_id)) continue
    byClass.set(m.class_id, [...(byClass.get(m.class_id) || []), m])
  }
  return Array.from(byClass.values()).map((rows) => {
    const first = rows[0]
    const holidayDates = rows.filter((r) => r.old_is_holiday).map((r) => r.old_date)
    const own = (holidays.data || []).filter((h: any) => h.type === 'national' || h.branches?.includes(first.branch_id))
    return {
      classId: first.class_id,
      className: first.class_name,
      subjectName: first.subject_name || first.class_name,
      branchId: first.branch_id,
      holidayDates,
      nextDate: first.new_date,
      startTime: first.start_time.slice(0, 5),
      endTime: first.end_time.slice(0, 5),
      newEndDate: rows[rows.length - 1].new_date,
      sessions: rows.length,
      blocked: first.blocked,
      clash: rows.some((r) => r.clash),
      closures: closuresFor(own, holidayDates),
    }
  })
}

export async function GET(request: NextRequest) {
  const { scope, error } = await auth(request)
  if (error) return error
  try {
    return NextResponse.json({ classes: await loadMoves(scope!) })
  } catch (e) {
    console.error('[holidays/session-moves] preview failed:', e)
    return NextResponse.json({ error: 'ตรวจคาบที่ตรงวันหยุดไม่สำเร็จ' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const { scope, error } = await auth(request)
  if (error) return error

  let moved: string[] = []
  try {
    const body = await request.json()
    const wanted: unknown[] = Array.isArray(body.classIds) ? body.classIds : []
    // Only classes this person may touch and that still need moving
    const targets = (await loadMoves(scope!)).filter((c) => !c.blocked && wanted.includes(c.classId))
    if (targets.length === 0) return NextResponse.json({ error: 'ไม่มีคลาสที่ต้องเลื่อนแล้ว' }, { status: 409 })

    const db = createServiceClient() as any
    const today = bangkokToday()
    const applied = await db.rpc('apply_holiday_session_moves', { p_from: today, p_class_ids: targets.map((c) => c.classId) })
    if (applied.error) throw applied.error
    moved = applied.data || []
    if (!body.notify || moved.length === 0) return NextResponse.json({ moved: moved.length, families: 0, recipients: 0 })

    const families = await db.rpc('get_class_move_families', { p_class_ids: moved, p_from: today })
    if (families.error) throw families.error
    const closuresOf = new Map(targets.map((c) => [c.classId, c.closures]))
    const items = (families.data || []).flatMap((f: { line_ids: string[]; lessons: (MoveLesson & { classId: string })[] }) => {
      const closures = Array.from(
        new Map(f.lessons.flatMap((l) => closuresOf.get(l.classId) || []).map((c) => [`${c.from}${c.to}${c.name}`, c])).values()
      )
      const text = buildClassMoveMessage(closures, f.lessons)
      const students = Array.from(new Set(f.lessons.map((l) => l.student))).join(', ')
      return f.line_ids.map((to) => ({
        to,
        messages: [{ type: 'text', text }],
        log: { type: 'schedule-change' as const, recipientType: 'parent' as const, studentName: students, messagePreview: text },
      }))
    })
    const queued = await enqueueLineBatch(items)
    return NextResponse.json({ moved: moved.length, families: (families.data || []).filter((f: any) => f.line_ids.length).length, recipients: queued })
  } catch (e) {
    console.error('[holidays/session-moves] apply failed:', e)
    return NextResponse.json(
      { error: moved.length ? `เลื่อนแล้ว ${moved.length} คลาส แต่ส่ง LINE ไม่สำเร็จ` : 'เลื่อนคาบเรียนไม่สำเร็จ', moved: moved.length },
      { status: 500 }
    )
  }
}
