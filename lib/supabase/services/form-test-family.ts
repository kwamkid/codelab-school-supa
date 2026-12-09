// Admin test mode ("ทดลองกรอกฟอร์ม", owner 2026-12-10) for the parent signup + leave-request forms.
// Pattern + checklist: lib/server/form-test.ts. People: lib/form-test-sample.ts (FORM_TEST_FAMILY).
//
// Signup: every test submission writes a parents + students row flagged is_test, never linked to a
//   LINE id → no LINE/portal access, out of /parents, /students, searches, phone checks, reports.
// Leave:  the sample family (fixed ids, is_test) is "virtually" enrolled in real running classes — no
//   enrollments row, so class rosters/counts/revenue never see them. Test leaves are makeup_classes
//   is_test rows that can never be scheduled (DB check makeup_classes_test_pending_only), write no
//   attendance row, no activity log and send nothing. Data comes from form_test_liff_schedule /
//   form_test_liff_makeup (same shape as the LIFF RPCs → same presenters as the parent pages).

import { createServiceClient } from '../server';
import { FORM_TEST_FAMILY } from '@/lib/form-test-sample';
import type { FormTestActor } from '@/lib/server/form-test';
import { buildMakeupView, getMakeupQuota } from './liff-data';
import { presentScheduleData } from './liff-schedule';

/** The leave form's sample family — fixed ids so its leaves survive reloads; signup clear never touches it. */
export const SAMPLE_PARENT_ID = '00000000-0000-4000-8000-0000000f0001';
const SAMPLE_KID_IDS = ['00000000-0000-4000-8000-0000000f0011', '00000000-0000-4000-8000-0000000f0012'];

const db = () => createServiceClient() as any;

function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

function bangkokToday() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
}

// ---- signup ---------------------------------------------------------------

export interface TestSignupInput {
  parentName: string;
  parentPhone: string;
  student: {
    name: string;
    nickname: string;
    birthdate: string;
    gender?: 'M' | 'F';
    schoolName?: string | null;
    gradeLevel?: string | null;
  };
}

/** Same checks as registerParentWithStudent, written as an is_test family (a test phone is reused). */
export async function registerTestFamily(actor: FormTestActor, input: TestSignupInput) {
  const s = input.student || ({} as TestSignupInput['student']);
  const phone = (input.parentPhone || '').replace(/[-\s]/g, '');
  if (!s.name || !s.nickname || !s.birthdate) fail('กรุณากรอกข้อมูลนักเรียนให้ครบถ้วน');
  if (!input.parentName?.trim() || !phone) fail('กรุณากรอกชื่อและเบอร์โทรผู้ปกครอง');
  const sb = db();

  const { data: same } = await sb
    .from('parents')
    .select('id')
    .eq('phone', phone)
    .eq('is_test', true)
    .neq('id', SAMPLE_PARENT_ID)
    .limit(1);
  let parentId: string | undefined = same?.[0]?.id;
  if (!parentId) {
    const { data, error } = await sb
      .from('parents')
      .insert({ display_name: input.parentName.trim(), phone, is_test: true, line_user_id: null })
      .select('id')
      .single();
    if (error) throw error;
    parentId = data.id;
  }

  const { data: kids } = await sb.from('students').select('id, nickname, birthdate').eq('parent_id', parentId);
  const dup = (kids || []).find(
    (k: any) =>
      (k.nickname || '').trim().toLowerCase() === s.nickname.trim().toLowerCase() &&
      String(k.birthdate || '').slice(0, 10) === String(s.birthdate).slice(0, 10)
  );
  if (dup) return { ok: true, parentId, studentId: dup.id, alreadyRegistered: true, by: actor.adminName };

  const { data: student, error } = await sb
    .from('students')
    .insert({
      parent_id: parentId,
      name: s.name.trim(),
      nickname: s.nickname.trim(),
      birthdate: s.birthdate,
      gender: s.gender || 'M',
      school_name: s.schoolName?.trim() || null,
      grade_level: s.gradeLevel?.trim() || null,
      is_active: true,
      is_test: true,
    })
    .select('id')
    .single();
  if (error) throw error;
  return { ok: true, parentId, studentId: student.id };
}

/** Delete every signup test family (students cascade) — the leave sample family stays. */
export async function clearSignupTestData() {
  const sb = db();
  const { data, error } = await sb.from('parents').delete().eq('is_test', true).neq('id', SAMPLE_PARENT_ID).select('id');
  if (error) throw error;
  return (data || []).length;
}

// ---- leave: sample family + virtual enrollments ---------------------------

async function ensureSampleFamily() {
  const sb = db();
  const f = FORM_TEST_FAMILY;
  const { data: p } = await sb.from('parents').select('id').eq('id', SAMPLE_PARENT_ID).maybeSingle();
  if (!p) {
    const { error } = await sb.from('parents').insert({
      id: SAMPLE_PARENT_ID, display_name: f.parentName, phone: f.phone, email: f.email, is_test: true, line_user_id: null,
    });
    if (error) throw error;
  }
  const { data: have } = await sb.from('students').select('id').in('id', SAMPLE_KID_IDS);
  const haveIds = new Set((have || []).map((r: any) => r.id));
  const missing = f.kids
    .map((k, i) => ({ k, id: SAMPLE_KID_IDS[i] }))
    .filter(({ id }) => id && !haveIds.has(id))
    .map(({ k, id }) => ({
      id,
      parent_id: SAMPLE_PARENT_ID,
      name: k.name,
      nickname: k.nickname,
      birthdate: k.birthdate,
      gender: k.name.startsWith('ด.ญ.') ? 'F' : 'M',
      school_name: k.schoolName,
      grade_level: k.gradeLevel,
      is_active: true,
      is_test: true,
    }));
  if (missing.length) {
    const { error } = await sb.from('students').insert(missing);
    if (error) throw error;
  }
}

/**
 * Sample kid → real class pairs. Kids sit in the first running classes that still have sessions ahead
 * (stable order); classes that already hold a test leave stay on the list so the leave never vanishes.
 */
async function virtualEnrollments(): Promise<{ student_id: string; class_id: string }[]> {
  await ensureSampleFamily();
  const sb = db();
  const today = bangkokToday();
  const { data: classes } = await sb
    .from('classes')
    .select('id')
    .in('status', ['published', 'started'])
    .gte('end_date', today)
    .order('start_date', { ascending: true })
    .order('id', { ascending: true })
    .limit(20);
  const picked: string[] = [];
  for (const c of (classes || []) as any[]) {
    const { count } = await sb
      .from('class_schedules')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', c.id)
      .neq('status', 'cancelled')
      .gt('session_date', today);
    if ((count || 0) > 0) picked.push(c.id);
    if (picked.length === SAMPLE_KID_IDS.length) break;
  }
  const pairs = new Map<string, { student_id: string; class_id: string }>();
  SAMPLE_KID_IDS.forEach((sid, i) => {
    const cid = picked[i] || picked[0];
    if (cid) pairs.set(`${sid}|${cid}`, { student_id: sid, class_id: cid });
  });
  const { data: leaves } = await sb
    .from('makeup_classes')
    .select('student_id, original_class_id')
    .eq('is_test', true)
    .in('student_id', SAMPLE_KID_IDS);
  for (const l of (leaves || []) as any[]) {
    pairs.set(`${l.student_id}|${l.original_class_id}`, { student_id: l.student_id, class_id: l.original_class_id });
  }
  return [...pairs.values()];
}

export async function getTestScheduleEvents(start: Date, end: Date) {
  const enrolls = await virtualEnrollments();
  const { data, error } = await db().rpc('form_test_liff_schedule', {
    p_enrolls: enrolls,
    p_start: start.toISOString().split('T')[0],
    p_end: end.toISOString().split('T')[0],
  });
  if (error) throw error;
  return presentScheduleData(data);
}

export async function getTestMakeupData() {
  const enrolls = await virtualEnrollments();
  const sb = db();
  const quota = await getMakeupQuota(sb);
  const { data, error } = await sb.rpc('form_test_liff_makeup', { p_enrolls: enrolls });
  if (error) throw error;
  return buildMakeupView(data, quota);
}

/** requestLeave() for the sample family: same checks, is_test row, nothing else written or sent. */
export async function requestTestLeave(
  actor: FormTestActor,
  payload: { studentId: string; classId: string; scheduleId: string; reason?: string; type?: string }
) {
  const { studentId, classId, scheduleId, reason, type } = payload;
  if (!studentId || !classId || !scheduleId) fail('ข้อมูลไม่ครบถ้วน');
  const enrolls = await virtualEnrollments();
  if (!enrolls.some((e) => e.student_id === studentId && e.class_id === classId)) fail('ไม่พบข้อมูลการลงทะเบียน', 404);
  const sb = db();

  const { data: schedule } = await sb.from('class_schedules').select('*').eq('id', scheduleId).eq('class_id', classId).single();
  if (!schedule) fail('ไม่พบข้อมูลคาบเรียน', 404);
  if (new Date(schedule.session_date) < new Date()) fail('ไม่สามารถลาย้อนหลังได้');

  const { data: existing } = await sb
    .from('makeup_classes')
    .select('id')
    .eq('student_id', studentId)
    .eq('original_schedule_id', scheduleId)
    .eq('is_test', true)
    .eq('status', 'pending')
    .limit(1);
  if (existing?.length) fail('มีการขอลาในคาบนี้แล้ว');

  const quota = await getMakeupQuota(sb);
  const { count } = await sb
    .from('makeup_classes')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', studentId)
    .eq('original_class_id', classId)
    .eq('is_test', true)
    .eq('counts_toward_quota', true)
    .neq('status', 'cancelled');
  const used = count || 0;
  if (used >= quota) fail(`ใช้สิทธิ์ลาครบ ${quota} ครั้งแล้ว`);

  const [{ data: student }, { data: cls }] = await Promise.all([
    sb.from('students').select('name, nickname').eq('id', studentId).single(),
    sb.from('classes').select('name, code, subject_id, branch_id, subjects(name), branches(name)').eq('id', classId).single(),
  ]);
  const { data: row, error } = await sb
    .from('makeup_classes')
    .insert({
      type: type || 'scheduled',
      original_class_id: classId,
      original_schedule_id: scheduleId,
      original_session_number: schedule.session_number || 0,
      original_session_date: schedule.session_date,
      class_name: cls?.name || null,
      class_code: cls?.code || null,
      subject_id: cls?.subject_id || null,
      subject_name: cls?.subjects?.name || null,
      student_id: studentId,
      student_name: student?.name || null,
      student_nickname: student?.nickname || null,
      parent_id: SAMPLE_PARENT_ID,
      parent_name: FORM_TEST_FAMILY.parentName,
      parent_phone: FORM_TEST_FAMILY.phone,
      parent_line_user_id: null,
      branch_id: cls?.branch_id || null,
      branch_name: cls?.branches?.name || null,
      request_date: new Date().toISOString(),
      requested_by: SAMPLE_PARENT_ID, // uuid NOT NULL — the real path stores the parent id too
      requested_via: 'liff',
      requested_by_line_id: null,
      requested_by_name: `${FORM_TEST_FAMILY.parentName} (ทดลองโดย ${actor.adminName})`,
      requested_by_role: 'primary',
      reason: reason || 'ลาผ่านระบบ LIFF',
      status: 'pending',
      counts_toward_quota: true,
      is_test: true,
    })
    .select('id')
    .single();
  if (error) throw error;
  return {
    ok: true,
    makeupId: row.id,
    quotaUsed: used + 1,
    quotaLimit: Number.isFinite(quota) ? quota : null,
    quotaDetails: { scheduled: used + 1, absences: 0, total: used + 1, limit: quota },
  };
}

export async function cancelTestLeave(payload: { makeupId: string; studentId: string }) {
  if (!payload.makeupId || !payload.studentId) fail('ข้อมูลไม่ครบถ้วน');
  const sb = db();
  const { data: m } = await sb.from('makeup_classes').select('*').eq('id', payload.makeupId).eq('is_test', true).maybeSingle();
  if (!m) fail('ไม่พบข้อมูลการลา', 404);
  if (m.student_id !== payload.studentId) fail('ไม่มีสิทธิ์ดำเนินการ', 403);
  if (m.status !== 'pending') fail('ไม่สามารถยกเลิกได้ เนื่องจากมีการนัดเรียนชดเชยแล้ว');
  const { error } = await sb.from('makeup_classes').delete().eq('id', m.id).eq('is_test', true);
  if (error) throw error;
  return { ok: true, message: 'ยกเลิกการลาเรียนเรียบร้อยแล้ว' };
}

/** Delete every test leave, then the sample family (recreated on the next test visit). */
export async function clearLeaveTestData() {
  const sb = db();
  const { data, error } = await sb.from('makeup_classes').delete().eq('is_test', true).select('id');
  if (error) throw error;
  const { error: pErr } = await sb.from('parents').delete().eq('id', SAMPLE_PARENT_ID).eq('is_test', true);
  if (pErr) throw pErr;
  return (data || []).length;
}
