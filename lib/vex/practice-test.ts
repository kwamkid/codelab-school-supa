// Admin test mode of the parent "ขอวันซ้อม" form (pattern: lib/server/form-test.ts, owner 2026-12-10).
// The admin plays a parent of a real team of the current season: proposals go on that team's real kids
// (parents may propose for teammates anyway), flagged is_test with parent_id = the admin's id.
// is_test rows: out of the parent calendars (/liff/team, /team), the admin calendar + pending badge
// (GET /api/admin/vex/practices without ?test=1), the teacher digest, and never notify (lib/vex/notify.ts).

import { vexDb } from '@/lib/vex/supabase'
import { currentSeason } from '@/lib/vex/seasons'
import type { FormTestActor } from '@/lib/server/form-test'

function fail(message: string): never {
  throw Object.assign(new Error(message), { status: 400 })
}

async function teamsOfSeason() {
  const season = await currentSeason()
  let q = vexDb().from('teams').select('id, team_number, name, level').order('team_number')
  if (season) q = q.eq('season', season)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data || []) as { id: string; team_number: string; name: string | null; level: string }[]
}

/** Teams to pick from + the chosen team's kids and its test proposals (same shapes as /api/liff/team). */
export async function getPracticeTestData(actor: FormTestActor, teamId?: string | null) {
  const teams = await teamsOfSeason()
  const team = teams.find((t) => t.id === teamId) || teams[0] || null
  if (!team) return { teams, team: null, kids: [], practices: [], parentId: actor.testAdminId }
  const db = vexDb()
  const [kidRes, prRes] = await Promise.all([
    db.from('kids').select('id, nickname').eq('team_id', team.id).order('nickname'),
    db.from('practices').select('*').eq('team_id', team.id).eq('is_test', true).order('practice_date'),
  ])
  if (kidRes.error) throw new Error(kidRes.error.message)
  if (prRes.error) throw new Error(prRes.error.message)
  return { teams, team, kids: kidRes.data || [], practices: prRes.data || [], parentId: actor.testAdminId }
}

export async function proposePracticeTest(
  actor: FormTestActor,
  input: { kidIds?: string[]; dates?: string[]; startTime?: string; endTime?: string; note?: string }
) {
  const kidIds = (input.kidIds || []).filter(Boolean)
  const dates = (input.dates || []).filter(Boolean)
  if (!kidIds.length) fail('เลือกเด็กอย่างน้อย 1 คน')
  if (!dates.length) fail('เลือกวันซ้อมอย่างน้อย 1 วัน')
  if (input.startTime && input.endTime && input.endTime <= input.startTime) fail('เวลาสิ้นสุดต้องหลังเวลาเริ่ม')
  const db = vexDb()
  const { data: kids, error: kErr } = await db.from('kids').select('id, team_id').in('id', kidIds)
  if (kErr) throw new Error(kErr.message)
  if ((kids || []).length !== kidIds.length) fail('ไม่พบเด็กในทีมนี้')
  const rows = (kids || []).flatMap((k: any) =>
    dates.map((d) => ({
      team_id: k.team_id,
      kid_id: k.id,
      parent_id: actor.testAdminId,
      practice_date: d,
      start_time: input.startTime || null,
      end_time: input.endTime || null,
      note: input.note || null,
      status: 'proposed',
      is_test: true,
    }))
  )
  const { data, error } = await db.from('practices').insert(rows).select('*')
  if (error) throw new Error(error.message)
  return { ok: true, created: (data || []).length, practices: data || [] }
}

async function ownTestRow(actor: FormTestActor, id: string) {
  const { data } = await vexDb().from('practices').select('*').eq('id', id).eq('is_test', true).maybeSingle()
  if (!data) fail('ไม่พบคำขอ')
  if (data.parent_id !== actor.testAdminId) fail('ไม่มีสิทธิ์แก้ไขคำขอนี้')
  if (data.status !== 'proposed') fail('คำขอนี้ถูกตรวจแล้ว แก้ไข/ลบไม่ได้')
  return data
}

export async function updatePracticeTest(
  actor: FormTestActor,
  id: string,
  patch: { date?: string; startTime?: string | null; endTime?: string | null; note?: string | null }
) {
  await ownTestRow(actor, id)
  const update: any = {}
  if (patch.date !== undefined) update.practice_date = patch.date
  if (patch.startTime !== undefined) update.start_time = patch.startTime || null
  if (patch.endTime !== undefined) update.end_time = patch.endTime || null
  if (patch.note !== undefined) update.note = patch.note || null
  if (update.start_time && update.end_time && update.end_time <= update.start_time) fail('เวลาสิ้นสุดต้องหลังเวลาเริ่ม')
  const { data, error } = await vexDb().from('practices').update(update).eq('id', id).eq('is_test', true).select('*')
  if (error) throw new Error(error.message)
  return { ok: true, practice: (data || [])[0] || null }
}

export async function deletePracticeTest(actor: FormTestActor, id: string) {
  await ownTestRow(actor, id)
  const { error } = await vexDb().from('practices').delete().eq('id', id).eq('is_test', true)
  if (error) throw new Error(error.message)
  return { ok: true }
}

/** Remove every test proposal (any admin, any team) → how many. */
export async function clearPracticeTestData() {
  const { data, error } = await vexDb().from('practices').delete().eq('is_test', true).select('id')
  if (error) throw new Error(error.message)
  return (data || []).length
}
