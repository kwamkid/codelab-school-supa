// lib/supabase/services/liff-vex-builder.ts — parent app: which kids may use the 3D builder, and their PIN.
// The PIN is stored hashed and can never be shown again, only replaced.

import { setStudentPin, studentsWithBuilder } from '@/lib/server/student-session'
import { pinProblem } from '@/lib/vex/pin'
import { vexDb } from '@/lib/vex/supabase'
import { createServiceClient } from '../server'
import { getViewerContext, logLiffActivity } from './liff-data'

export interface BuilderKid {
  id: string
  name: string
  code: string
  hasPin: boolean
}

async function family(lineUserId: string) {
  const supabase = createServiceClient() as any
  const viewer = await getViewerContext(supabase, lineUserId)
  if (!viewer) return { supabase, viewer, students: [] as any[] }
  const { data, error } = await supabase.from('students').select('id, name, nickname, student_code, birthdate')
    .eq('parent_id', viewer.parent.id).eq('is_active', true).order('birthdate')
  if (error) throw error
  const allowed = await studentsWithBuilder(data.map((s: any) => s.id))
  return { supabase, viewer, students: (data as any[]).filter((s) => s.student_code && allowed.has(s.id)) }
}

export async function getBuilderKids(lineUserId: string): Promise<BuilderKid[]> {
  const { students } = await family(lineUserId)
  if (!students.length) return []
  const { data, error } = await vexDb().from('student_logins').select('student_id').in('student_id', students.map((s) => s.id))
  if (error) throw error
  const set = new Set(data.map((r: any) => r.student_id))
  return students.map((s) => ({ id: s.id, name: s.nickname || s.name, code: s.student_code, hasPin: set.has(s.id) }))
}

/** Returns a Thai message when refused, else null. */
export async function setBuilderPin(lineUserId: string, studentId: string, pin: string): Promise<string | null> {
  const { supabase, viewer, students } = await family(lineUserId)
  const student = students.find((s) => s.id === studentId)
  if (!viewer || !student) return 'ไม่พบนักเรียนที่ลงคอร์ส VEX'
  const problem = pinProblem(pin, student.birthdate)
  if (problem) return problem
  await setStudentPin(studentId, pin, viewer.actorName)
  await logLiffActivity(supabase, viewer, 'vex_builder.pin', { studentId })
  return null
}
