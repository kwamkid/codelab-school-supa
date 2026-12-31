// lib/server/vex-builds.ts — who may see, change, copy and publish a saved 3D model (vex.builds). Staff and student
// routes are thin wrappers around this file, so the rules exist once.
//   own model        its owner; admins may open and change those of staff, and open those of students
//   template (live)  everybody looks and copies · changed or removed by its owner (staff) and admins · a student may only take theirs back
//   template (pending / rejected)  the student who sent it, and staff, who approve it

import { NextResponse } from 'next/server'
import { requireViewer } from '@/lib/vex/api'
import { restSelect } from '@/lib/supabase/rest'
import type { SharedState } from '@/lib/vex/parts'
import { BUILD_LIST_COLUMNS, buildPatch, buildsTable, newBuild } from './vex-parts'

export type Who = { kind: 'staff'; id: string; name: string | null; admin: boolean } | { kind: 'student'; id: string; name: string }

/** Own models a student may keep. */
const MAX_MODELS = 50
const LIST = 120
const COLUMNS = `${BUILD_LIST_COLUMNS},template,source_id,copied_from,reject_reason,student_id`
/** what a snapshot takes over from the original */
const CONTENT = 'name,data,thumb,stats,part_count,created_by,created_by_name,student_id'

class Refused extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}
const missing = () => new Refused('ไม่พบโมเดลนี้', 404)
/** PostgREST answer → rows, or throws. */
const rows = ({ data, error }: { data: any; error: any }): any[] => {
  if (error) throw error.code === '23505' ? new Refused('มีคนกดพร้อมกัน ลองอีกครั้ง') : new Error(error.message)
  return Array.isArray(data) ? data : data ? [data] : []
}

const ownerColumn = (who: Who) => (who.kind === 'student' ? 'student_id' : 'created_by')
const ownerRow = (who: Who) => (who.kind === 'student' ? { student_id: who.id, created_by_name: who.name } : { created_by: who.id, created_by_name: who.name })
const isMine = (who: Who, row: any) => row[ownerColumn(who)] === who.id
const isAdmin = (who: Who) => who.kind === 'staff' && who.admin
/** Change, rename, delete, publish. Admins: everything of staff; students' own models stay theirs. */
const mayEdit = (who: Who, row: any) => (row.template
  ? who.kind === 'staff' && (who.admin || isMine(who, row))
  : isMine(who, row) || (isAdmin(who) && !row.student_id))
const maySee = (who: Who, row: any) => row.template === 'live' || isMine(who, row) || (row.template ? who.kind === 'staff' : isAdmin(who))

async function read(id: string, columns: string): Promise<any> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw missing()
  const [row] = rows(await buildsTable().select(`${columns},template,source_id,created_by,student_id`).eq('id', id).limit(1))
  if (!row) throw missing()
  return row
}
async function readToEdit(who: Who, id: string, columns = 'id'): Promise<any> {
  const row = await read(id, columns)
  if (!maySee(who, row)) throw missing()
  if (!mayEdit(who, row)) throw new Refused('แก้ได้เฉพาะโมเดลของตัวเอง กดคัดลอกไปงานของฉันก่อน', 403)
  return row
}

/** Row of the database → card of the start page. */
const card = (who: Who, row: any) => ({
  id: row.id, name: row.name, part_count: row.part_count, created_by_name: row.created_by_name, updated_at: row.updated_at, thumb: row.thumb, system: row.system,
  template: row.template, copied_from: row.copied_from, by_student: !!row.student_id, mine: isMine(who, row), canEdit: mayEdit(who, row),
})

export async function listBuilds(who: Who) {
  const table = () => buildsTable().select(COLUMNS).order('updated_at', { ascending: false }).limit(LIST)
  const none = Promise.resolve({ data: [], error: null })
  const [mine, live, sent, pending, others] = (await Promise.all([
    table().is('template', null).eq(ownerColumn(who), who.id),
    table().eq('template', 'live'),
    buildsTable().select('id,source_id,template,reject_reason,updated_at').not('template', 'is', null).not('source_id', 'is', null).eq(ownerColumn(who), who.id),
    who.kind === 'staff' ? table().eq('template', 'pending') : none,
    isAdmin(who) ? table().is('template', null).is('student_id', null).or(`created_by.is.null,created_by.neq.${who.id}`) : none,
  ])).map(rows)
  const shared = (row: any): SharedState | null => {
    const versions = sent.filter((s) => s.source_id === row.id)
    const waiting = versions.find((s) => s.template !== 'live')
    const now = versions.find((s) => s.template === 'live')
    const last = waiting ?? now
    return last ? { live: now?.id ?? null, waiting: waiting?.id ?? null, state: last.template, reason: waiting?.reject_reason ?? null, stale: row.updated_at > last.updated_at } : null
  }
  return {
    builds: mine.map((r) => ({ ...card(who, r), shared: shared(r) })),
    templates: live.map((r) => card(who, r)),
    pending: pending.map((r) => card(who, r)),
    others: others.map((r) => card(who, r)),
  }
}

export async function countPending(): Promise<number> {
  const { count, error } = await buildsTable().select('id', { count: 'exact', head: true }).eq('template', 'pending')
  if (error) throw new Error(error.message)
  return count ?? 0
}

export async function openBuild(who: Who, id: string) {
  const row = await read(id, 'id,name,data,created_by_name')
  if (!maySee(who, row)) throw missing()
  return { id: row.id, name: row.name, data: row.data, canEdit: mayEdit(who, row), template: row.template, by: row.created_by_name }
}

async function add(who: Who, row: object): Promise<string> {
  if (who.kind === 'student') {
    const { count, error } = await buildsTable().select('id', { count: 'exact', head: true }).eq('student_id', who.id).is('template', null)
    if (error) throw new Error(error.message)
    if ((count ?? 0) >= MAX_MODELS) throw new Refused(`เก็บได้ ${MAX_MODELS} โมเดล ลบอันเก่าก่อนนะ`)
  }
  return rows(await buildsTable().insert({ ...row, ...ownerRow(who) }).select('id'))[0].id
}

export const createBuild = (who: Who, body: any) => add(who, newBuild(body))

export async function changeBuild(who: Who, id: string, body: any) {
  await readToEdit(who, id)
  rows(await buildsTable().update(buildPatch(body)).eq('id', id).select('id'))
}

export async function deleteBuild(who: Who, id: string) {
  const row = await read(id, 'id')
  // a student may also take back what they sent in or published
  if (!mayEdit(who, row) && !isMine(who, row)) throw maySee(who, row) ? new Refused('ลบได้เฉพาะโมเดลของตัวเอง', 403) : missing()
  // what still waits for approval goes with its original; what is live stays
  if (!row.template) rows(await buildsTable().delete().eq('source_id', id).in('template', ['pending', 'rejected']).select('id'))
  rows(await buildsTable().delete().eq('id', id).select('id'))
}

/** Template (or own model) → a new model of `who`. */
export async function copyBuild(who: Who, id: string): Promise<string> {
  const row = await read(id, 'name,data,thumb,stats,part_count,created_by_name')
  if (!maySee(who, row)) throw missing()
  const { name, data, thumb, stats, part_count } = row
  return add(who, { name, data, thumb, stats, part_count, copied_from: `${name}${row.created_by_name ? ` ของ ${row.created_by_name}` : ''}` })
}

/** Own model → the centre: staff at once, students after a teacher has said yes. Again = the new version. */
export async function shareBuild(who: Who, id: string): Promise<'live' | 'pending'> {
  const row = await readToEdit(who, id, CONTENT)
  if (row.template) throw new Refused('โมเดลนี้เป็นแม่แบบอยู่แล้ว')
  const state = who.kind === 'student' ? 'pending' : 'live'
  let by = row.created_by_name
  if (who.kind === 'student') {
    // everybody sees it: the nickname only, never the full name
    const [me] = await restSelect<{ nickname: string | null }>('students', { id: `eq.${who.id}`, select: 'nickname', limit: '1' })
    by = me?.nickname?.trim() || 'นักเรียน'
  }
  const snapshot = {
    name: row.name, data: row.data, thumb: row.thumb, stats: row.stats, part_count: row.part_count, created_by: row.created_by, student_id: row.student_id, created_by_name: by,
    source_id: id, template: state, reject_reason: null, reviewed_by: null, reviewed_at: null, updated_at: new Date().toISOString(),
  }
  const [old] = rows(await buildsTable().select('id').eq('source_id', id).in('template', state === 'live' ? ['live'] : ['pending', 'rejected']).limit(1))
  rows(await (old ? buildsTable().update(snapshot).eq('id', old.id) : buildsTable().insert(snapshot)).select('id'))
  return state
}

/** A teacher or admin says yes or no to what a student sent in. */
export async function reviewBuild(who: Who, id: string, ok: boolean, why: unknown) {
  if (who.kind !== 'staff') throw new Refused('Forbidden', 403)
  const row = await read(id, `${CONTENT},updated_at`)
  if (row.template !== 'pending') throw new Refused('รายการนี้ถูกตรวจไปแล้ว')
  // updated_at stays the moment it was sent in: that is how we know the original has moved on
  const seen = { reviewed_by: who.id, reviewed_at: new Date().toISOString() }
  if (!ok) {
    const reason = typeof why === 'string' ? why.trim().slice(0, 300) : ''
    if (!reason) throw new Refused('บอกเหตุผลให้เด็กรู้ด้วย')
    rows(await buildsTable().update({ template: 'rejected', reject_reason: reason, ...seen }).eq('id', id).eq('template', 'pending').select('id'))
    return
  }
  const [live] = row.source_id ? rows(await buildsTable().select('id').eq('source_id', row.source_id).eq('template', 'live').limit(1)) : []
  if (!live) {
    const done = rows(await buildsTable().update({ template: 'live', reject_reason: null, ...seen }).eq('id', id).eq('template', 'pending').select('id'))
    if (!done.length) throw new Refused('รายการนี้ถูกตรวจไปแล้ว')
    return
  }
  // a newer version of one that is live: it keeps its place
  rows(await buildsTable().update({ name: row.name, data: row.data, thumb: row.thumb, stats: row.stats, part_count: row.part_count, created_by_name: row.created_by_name, updated_at: row.updated_at, ...seen }).eq('id', live.id).select('id'))
  rows(await buildsTable().delete().eq('id', id).select('id'))
}

// ── routes ──
export const refusal = (e: any) => NextResponse.json({ error: e?.message || 'Server error' }, { status: e instanceof Refused ? e.status : 400 })

/** Guard + error handling of /api/admin/vex/builds/*. */
export async function asBuilder(request: Request, run: (who: Who) => Promise<object>): Promise<NextResponse> {
  const staff = await requireViewer(request)
  if (!staff.ok || !staff.adminId) return NextResponse.json({ error: staff.error }, { status: staff.status ?? 401 })
  try {
    const [me] = request.method === 'POST' ? await restSelect<{ display_name: string | null }>('admin_users', { id: `eq.${staff.adminId}`, select: 'display_name', limit: '1' }) : []
    return NextResponse.json(await run({ kind: 'staff', id: staff.adminId, name: me?.display_name ?? null, admin: staff.role !== 'teacher' }))
  } catch (e) {
    return refusal(e)
  }
}
