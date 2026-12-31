// lib/supabase/services/liff-courses.ts
// Courses of one family for the parent app (home, course page, renew / pay sheets, contact rows).
// Service role, scoped by the verified LINE id (secondary accounts resolve to the family).
//
// Same definitions as the staff side, so parents and staff see the same thing:
//   ending   = class ends within 30 days          (get_ending_students → /followups)
//   renewed  = same child in another live class that starts on/after this one   (same RPC)
//   unpaid   = active enrollment, payment pending|partial, class not finished  (cron reminders Part 5)

import { createServiceClient } from '../server';
import { getViewerContext } from './liff-data';

const ENDING_DAYS = 30;

export type CourseSessionState = 'attended' | 'done' | 'missed' | 'leave' | 'madeup' | 'next' | 'upcoming';

export interface CourseSession {
  scheduleId: string;
  number: number;
  date: string; // YYYY-MM-DD
  state: CourseSessionState;
  /** leave / missed: day of the booked makeup lesson */
  makeupDate: string | null;
}

export interface FamilyCourse {
  enrollmentId: string;
  studentId: string;
  studentName: string;
  classId: string;
  subjectName: string;
  subjectColor: string | null;
  branchId: string | null;
  branchName: string;
  startTime: string; // HH:MM
  endTime: string;
  startDate: string;
  endDate: string;
  sessions: CourseSession[];
  total: number;
  remaining: number;
  finished: boolean;
  ending: boolean;
  renewedTo: { subjectName: string; startDate: string } | null;
  unpaid: number;
}

export interface FamilyBranch {
  id: string;
  name: string;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  /** only for a branch the family still owes money to */
  accounts: { bankName: string; accountName: string; accountNumber: string }[];
}

/** Latest work of one kid: what the teacher wrote / photographed in a lesson (home page). */
export interface LatestWork {
  studentId: string;
  studentName: string;
  subjectName: string;
  number: number;
  date: string;
  feedback: string;
  photo: string | null;
}

export interface FamilyCoursesData {
  courses: FamilyCourse[];
  branches: FamilyBranch[];
  works: LatestWork[];
}

const EMPTY: FamilyCoursesData = { courses: [], branches: [], works: [] };

const day = (v: any) => String(v || '').slice(0, 10);
const time = (v: any) => String(v || '').slice(0, 5);

function must<T>(res: { data: T; error: any }): T {
  if (res.error) throw res.error;
  return res.data;
}

export async function getFamilyCourses(lineUserId: string): Promise<FamilyCoursesData> {
  const supabase = createServiceClient() as any;
  const viewer = await getViewerContext(supabase, lineUserId);
  if (!viewer) return EMPTY;

  const students: any[] = must(await supabase
    .from('students').select('id, name, nickname')
    .eq('parent_id', viewer.parent.id).eq('is_active', true)) || [];
  if (!students.length) return EMPTY;
  const studentIds = students.map((s) => s.id);
  const nameOf = new Map<string, string>(students.map((s) => [s.id, s.nickname || s.name]));

  // two FKs enrollments → classes, so the embed must name one
  const rows: any[] = (must<any[]>(await supabase
    .from('enrollments')
    .select(`id, student_id, class_id, status, final_price, paid_amount, payment_status,
      classes!enrollments_class_id_fkey(id, status, start_date, end_date, start_time, end_time, branch_id,
        subjects(name, color), branches(id, name, phone, location_lat, location_lng))`)
    .in('student_id', studentIds)
    .in('status', ['active', 'completed'])) || [])
    .filter((r) => r.classes && !['draft', 'cancelled'].includes(r.classes.status));
  if (!rows.length) return EMPTY;

  const classIds = Array.from(new Set(rows.map((r) => r.class_id)));
  const [schedules, attendance, makeups] = (await Promise.all([
    supabase.from('class_schedules').select('id, class_id, session_number, session_date')
      .in('class_id', classIds).neq('status', 'cancelled').order('session_date', { ascending: true }),
    supabase.from('attendance').select('schedule_id, student_id, status, feedback, photos').in('student_id', studentIds),
    supabase.from('makeup_classes').select('original_schedule_id, student_id, status, makeup_date')
      .in('student_id', studentIds).neq('status', 'cancelled'),
  ])).map((r) => (must<any[]>(r) || []));

  const attOf = new Map<string, string>(attendance.map((a: any) => [`${a.schedule_id}:${a.student_id}`, a.status]));
  const makeupOf = new Map<string, any>(makeups.map((m: any) => [`${m.original_schedule_id}:${m.student_id}`, m]));
  // Thai wall clock as a string: the server runs in UTC, never build Dates from class times
  const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }).slice(0, 16);
  const today = now.slice(0, 10);
  const endingBy = new Date(Date.parse(`${today}T00:00:00Z`) + ENDING_DAYS * 86_400_000).toISOString().slice(0, 10);

  const courses: FamilyCourse[] = rows.map((r) => {
    const c = r.classes;
    const endTime = time(c.end_time);
    let nextFound = false;
    const sessions: CourseSession[] = schedules.filter((s: any) => s.class_id === r.class_id).map((s: any) => {
      const key = `${s.id}:${r.student_id}`;
      const att = attOf.get(key);
      const mk = makeupOf.get(key);
      const passed = `${day(s.session_date)} ${endTime}` < now;
      let state: CourseSessionState;
      if (att === 'present' || att === 'late') state = 'attended';
      else if (mk?.status === 'completed') state = 'madeup';
      else if (mk || att === 'leave' || att === 'sick') state = 'leave';
      else if (att === 'absent') state = 'missed';
      else if (passed) state = 'done';
      else if (!nextFound) { state = 'next'; nextFound = true; }
      else state = 'upcoming';
      return { scheduleId: s.id, number: s.session_number, date: day(s.session_date), state, makeupDate: mk?.makeup_date ? day(mk.makeup_date) : null };
    });
    const remaining = sessions.filter((s) => `${s.date} ${endTime}` >= now).length;
    const finished = r.status === 'completed' || c.status === 'completed' || (sessions.length > 0 && remaining === 0);
    const owes = r.status === 'active' && ['published', 'started'].includes(c.status) && ['pending', 'partial'].includes(r.payment_status);
    return {
      enrollmentId: r.id,
      studentId: r.student_id,
      studentName: nameOf.get(r.student_id) || '',
      classId: r.class_id,
      subjectName: String(c.subjects?.name || '').trim(),
      subjectColor: c.subjects?.color || null,
      branchId: c.branch_id,
      branchName: c.branches?.name || '',
      startTime: time(c.start_time),
      endTime,
      startDate: day(c.start_date),
      endDate: sessions.length ? sessions[sessions.length - 1].date : day(c.end_date),
      sessions,
      total: sessions.length,
      remaining,
      finished,
      ending: false,
      renewedTo: null,
      unpaid: owes ? Math.max(0, Number(r.final_price || 0) - Number(r.paid_amount || 0)) : 0,
    };
  });

  for (const c of courses) {
    const next = courses
      .filter((o) => o.studentId === c.studentId && o.classId !== c.classId && !o.finished && o.startDate >= c.startDate)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (next) c.renewedTo = { subjectName: next.subjectName, startDate: next.startDate };
    c.ending = !c.finished && c.endDate <= endingBy;
  }
  // running courses first (next to end on top), then finished ones, latest first
  courses.sort((a, b) => Number(a.finished) - Number(b.finished)
    || (a.finished ? b.endDate.localeCompare(a.endDate) : a.endDate.localeCompare(b.endDate)));

  const scheduleOf = new Map<string, any>(schedules.map((s: any) => [s.id, s]));
  const subjectOf = new Map<string, string>(courses.map((c) => [c.classId, c.subjectName]));
  const works: LatestWork[] = studentIds.flatMap((id) => {
    const last = attendance
      .filter((a: any) => a.student_id === id && scheduleOf.has(a.schedule_id) && (a.feedback?.trim() || a.photos?.length))
      .map((a: any) => ({ a, s: scheduleOf.get(a.schedule_id) }))
      .sort((x: any, y: any) => day(y.s.session_date).localeCompare(day(x.s.session_date)))[0];
    return last ? [{
      studentId: id, studentName: nameOf.get(id) || '', subjectName: subjectOf.get(last.s.class_id) || '', number: last.s.session_number,
      date: day(last.s.session_date), feedback: String(last.a.feedback || '').trim(), photo: last.a.photos?.[0] || null,
    }] : [];
  });

  // branches of the running courses; none running → the latest one the family studied at
  const branchRow = new Map<string, any>(rows.filter((r) => r.classes.branches).map((r) => [r.classes.branch_id, r.classes.branches]));
  const live = courses.filter((c) => !c.finished);
  const ids = Array.from(new Set([...(live.length ? live : courses.slice(0, 1)), ...courses.filter((c) => c.unpaid > 0)].map((c) => c.branchId))).filter((id): id is string => !!id && branchRow.has(id));
  const oweIds = Array.from(new Set(courses.filter((c) => c.unpaid > 0).map((c) => c.branchId))).filter(Boolean);
  const banks: any[] = oweIds.length
    ? must<any[]>(await supabase.from('branch_payment_settings').select('branch_id, bank_accounts').in('branch_id', oweIds)) || []
    : [];
  const branches: FamilyBranch[] = ids.map((id) => {
    const b = branchRow.get(id);
    const accounts = (banks.find((x) => x.branch_id === id)?.bank_accounts || []) as any[];
    return {
      id,
      name: b.name,
      phone: b.phone || null,
      lat: b.location_lat != null ? Number(b.location_lat) : null,
      lng: b.location_lng != null ? Number(b.location_lng) : null,
      accounts: accounts.filter((a) => a?.accountNumber).map((a) => ({
        bankName: String(a.bankName || '').trim(), accountName: String(a.accountName || '').trim(), accountNumber: String(a.accountNumber).trim(),
      })),
    };
  });
  return { courses, branches, works };
}
