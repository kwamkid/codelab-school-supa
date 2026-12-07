// app/api/admin/vex/teams/route.ts
// GET  → list all VEX teams (with the two public link slugs).
// POST → create a team + two random 6-char tokens. 409 if (team_number, level) exists.

import { NextResponse } from 'next/server'
import { z } from 'zod'
import { vexDb } from '@/lib/vex/supabase'
import { createServiceClient } from '@/lib/supabase/server'
import { requireAdmin, requireViewer } from '@/lib/vex/api'
import { newTeamToken, linkSlug } from '@/lib/vex/tokens'
import { logAudit } from '@/lib/vex/audit'
import { LEVELS } from '@/lib/vex/types'
import { restSelect } from '@/lib/supabase/rest'
import { listSeasons, seasonFromQuery } from '@/lib/vex/seasons'

export const dynamic = 'force-dynamic'

const createSchema = z.object({
  team_number: z.string().trim().min(1).max(32),
  name: z.string().trim().max(120).optional(),
  level: z.enum(LEVELS as [string, ...string[]]),
  branch_id: z.string().uuid(),
  /** ครูผู้ดูแลทีม (public.teachers.id) — ไม่บังคับตอนสร้าง */
  coach_teacher_id: z.string().uuid().nullable().optional(),
  /** Engineering Notebook ฉบับกำลังทำ (Canva/Slides) — เปิดได้เท่านั้น ไม่ตรวจว่าเข้าถึงได้จริง */
  notebook_url: z.string().trim().url().max(1000).nullable().optional().or(z.literal('')),
  /** Engineering Notebook ฉบับส่งจริง (PDF บน Drive) */
  notebook_submit_url: z.string().trim().url().max(1000).nullable().optional().or(z.literal('')),
  // รหัสล็อกอิน vr.vex.com — ตัวอักษร/ตัวเลขล้วน (เช่น 24PV9X) ไม่ใช่ URL
  vr_skills_key: z.string().trim().max(32).nullable().optional().or(z.literal('')),
})

export async function GET(request: Request) {
  const admin = await requireViewer(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })

  try {
    const db = vexDb()
    // ?season= : default = current season (practices/EN/add-practice see only this season) · 'all' = every season
    const season = await seasonFromQuery(new URL(request.url))
    let q = db.from('teams').select('*').order('created_at', { ascending: false })
    if (season) q = q.eq('season', season)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    const teamRows = data || []

    // Attach each team's kids (nickname + whether the linked student's parent is
    // connected to LINE, so the UI can flag "not connected → won't get noti").
    const teamIds = teamRows.map((t: any) => t.id)
    const kidsByTeam = new Map<string, { id: string; nickname: string; student_id: string | null; hasLine: boolean }[]>()
    if (teamIds.length) {
      const { data: kids } = await db
        .from('kids')
        .select('id, team_id, nickname, student_id')
        .in('team_id', teamIds)
        .order('created_at', { ascending: true })
      const kidList = kids || []

      // student_id → parent has LINE?  (student → students.parent_id → parents.line_user_id)
      const studentIds = Array.from(new Set(kidList.map((k: any) => k.student_id).filter(Boolean)))
      const studentHasLine = new Map<string, boolean>()
      if (studentIds.length) {
        const students = await restSelect<{ id: string; parent_id: string | null }>('students', {
          id: `in.(${studentIds.join(',')})`,
          select: 'id,parent_id',
        })
        const parentIds = Array.from(new Set((students || []).map((s) => s.parent_id).filter(Boolean)))
        const parentHasLine = new Map<string, boolean>()
        if (parentIds.length) {
          const parents = await restSelect<{ id: string; line_user_id: string | null }>('parents', {
            id: `in.(${parentIds.join(',')})`,
            select: 'id,line_user_id',
          })
          for (const p of parents || []) parentHasLine.set(p.id, !!p.line_user_id)
        }
        for (const s of students || []) {
          studentHasLine.set(s.id, s.parent_id ? parentHasLine.get(s.parent_id) === true : false)
        }
      }

      for (const k of kidList) {
        const arr = kidsByTeam.get(k.team_id) || []
        arr.push({
          id: k.id,
          nickname: k.nickname,
          student_id: k.student_id ?? null,
          hasLine: k.student_id ? studentHasLine.get(k.student_id) === true : false,
        })
        kidsByTeam.set(k.team_id, arr)
      }
    }

    // Resolve branch names (public.branches, read-only).
    const branchIds = Array.from(new Set(teamRows.map((t: any) => t.branch_id).filter(Boolean)))
    const branchName = new Map<string, string>()
    if (branchIds.length) {
      const branches = await restSelect<{ id: string; name: string }>('branches', {
        id: `in.(${branchIds.join(',')})`,
        select: 'id,name',
      })
      for (const b of branches || []) branchName.set(b.id, b.name)
    }

    // ครูผู้ดูแล — อ่านผ่าน RPC get_active_teachers_with_avatar เพราะรูปครูมาจาก
    // profile_image หรือ Google avatar ของ admin_user ที่ผูกไว้ (อ่าน teachers ตรง ๆ
    // ได้ profile_image ว่างทุกคน). RPC คืนเฉพาะครูที่ยังใช้งานอยู่ — ครูที่ถูกปิด
    // ใช้งาน (ลาออก) จึงหลุดออกไปเอง แล้วทีมจะขึ้น "ยังไม่ได้ระบุครูผู้ดูแล"
    // เพื่อเตือนให้ตั้งครูใหม่ แทนที่จะโชว์ชื่อคนที่ไม่อยู่แล้ว
    const coachIds = Array.from(new Set(teamRows.map((t: any) => t.coach_teacher_id).filter(Boolean)))
    const coachInfo = new Map<string, { name: string; image: string | null }>()
    if (coachIds.length) {
      try {
        const svc = createServiceClient()
        const { data: withAvatar } = await (svc.rpc as any)('get_active_teachers_with_avatar')
        for (const c of (withAvatar || []) as any[]) {
          if (coachIds.includes(c.id)) {
            coachInfo.set(c.id, { name: c.nickname || c.name, image: c.profile_image || null })
          }
        }
      } catch (e) {
        console.error('[vex teams] coach avatar RPC failed:', e)
      }
    }

    const teams = teamRows.map((t: any) => ({
      ...t,
      eventLink: t.event_token ? linkSlug(t.team_number, t.event_token) : null,
      practiceLink: t.practice_token ? linkSlug(t.team_number, t.practice_token) : null,
      branchName: t.branch_id ? branchName.get(t.branch_id) ?? null : null,
      coachName: t.coach_teacher_id ? coachInfo.get(t.coach_teacher_id)?.name ?? null : null,
      coachImage: t.coach_teacher_id ? coachInfo.get(t.coach_teacher_id)?.image ?? null : null,
      kids: kidsByTeam.get(t.id) || [],
    }))
    return NextResponse.json({ teams, seasons: await listSeasons() })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const admin = await requireAdmin(request)
  if (!admin.ok) return NextResponse.json({ error: admin.error }, { status: admin.status })

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid input' }, { status: 400 })
  }
  const { team_number, name, level, branch_id, coach_teacher_id, notebook_url, notebook_submit_url, vr_skills_key } =
    parsed.data

  const db = vexDb()

  try {
    // Enforce unique (team_number, level, season) with a friendly 409 (there is also a DB
    // unique constraint, but we check first for a clean message). Numbers are reused next
    // season, so only this season counts; the new row gets season = vex.current_season().
    const { data: season } = await db.rpc('current_season')
    const { data: existing } = await db
      .from('teams')
      .select('id')
      .eq('team_number', team_number)
      .eq('level', level)
      .eq('season', season)
      .limit(1)
      .maybeSingle()
    if (existing) {
      return NextResponse.json(
        { error: `ทีม ${team_number} ระดับนี้มีอยู่แล้วในซีซั่น ${season}` },
        { status: 409 }
      )
    }

    const event_token = newTeamToken()
    const practice_token = newTeamToken()
    // `slug` column is unique — use the event link as the canonical slug.
    const slug = linkSlug(team_number, event_token)

    const { data: created, error } = await db
      .from('teams')
      .insert({
        team_number,
        name: name || null,
        level,
        branch_id,
        coach_teacher_id: coach_teacher_id || null,
        notebook_url: notebook_url || null,
        notebook_submit_url: notebook_submit_url || null,
        vr_skills_key: vr_skills_key ? vr_skills_key.toUpperCase() : null,
        event_token,
        practice_token,
        slug,
      })
      .select('*')
      .single()
    if (error) {
      // Unique-violation fallback (race with the check above).
      if ((error as any).code === '23505') {
        return NextResponse.json({ error: `ทีม ${team_number} ระดับนี้มีอยู่แล้ว` }, { status: 409 })
      }
      throw new Error(error.message)
    }

    await logAudit({
      actorType: 'admin',
      actorId: admin.adminId,
      actorName: admin.name,
      action: 'team.create',
      entity: 'team',
      entityId: created.id,
      after: created,
    })

    return NextResponse.json({
      team: {
        ...created,
        eventLink: linkSlug(created.team_number, created.event_token),
        practiceLink: linkSlug(created.team_number, created.practice_token),
      },
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
