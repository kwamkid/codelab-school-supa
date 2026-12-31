// lib/supabase/services/liff-vex-builder.ts — parent app: which kids may use the 3D builder, and their PIN.
// The PIN is made by us the first time the family looks (lib/vex/pin.ts).

import { studentPins, studentsWithBuilder } from '@/lib/server/student-session'
import { PART_URL_TTL_S, signPartFiles } from '@/lib/server/vex-parts'
import { DEMO_FILES } from '@/lib/vex/demo-robot'
import { createServiceClient } from '../server'
import { getViewerContext, logLiffActivity } from './liff-data'

export interface BuilderKid {
  id: string
  name: string
  code: string
  pin: string
}

async function family(lineUserId: string) {
  const supabase = createServiceClient() as any
  const viewer = await getViewerContext(supabase, lineUserId)
  if (!viewer) return { supabase, viewer, students: [] as any[] }
  const { data, error } = await supabase.from('students').select('id, name, nickname, student_code')
    .eq('parent_id', viewer.parent.id).eq('is_active', true).order('birthdate')
  if (error) throw error
  const allowed = await studentsWithBuilder(data.map((s: any) => s.id))
  return { supabase, viewer, students: (data as any[]).filter((s) => s.student_code && allowed.has(s.id)) }
}

export async function getBuilderKids(lineUserId: string): Promise<BuilderKid[]> {
  const { students } = await family(lineUserId)
  const pins = await studentPins(students.map((s) => s.id), 'system')
  return students.map((s) => ({ id: s.id, name: s.nickname || s.name, code: s.student_code, pin: pins.get(s.id) ?? '' }))
}

/** New PIN for one of the family's children; false = not theirs, or no VEX course. */
export async function renewBuilderPin(lineUserId: string, studentId: string): Promise<boolean> {
  const { supabase, viewer, students } = await family(lineUserId)
  if (!viewer || !students.some((s) => s.id === studentId)) return false
  await studentPins([studentId], viewer.actorName, true)
  await logLiffActivity(supabase, viewer, 'vex_builder.pin', { studentId })
  return true
}

/** Files of the demo robot (nothing else of the library) for a registered parent; null = not one. */
export async function getDemoFiles(lineUserId: string) {
  if (!(await getViewerContext(createServiceClient() as any, lineUserId))) return null
  return { urls: await signPartFiles(DEMO_FILES), ttl: PART_URL_TTL_S }
}
