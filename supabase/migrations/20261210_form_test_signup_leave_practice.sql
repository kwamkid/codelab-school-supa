-- Admin test mode ("ทดลองกรอกฟอร์ม", owner 2026-12-10) for three parent forms:
-- parent signup (parents/students), leave request (makeup_classes), VEX practice request (vex.practices).
-- Pattern: lib/server/form-test.ts. Test rows are flagged is_test, never linked to a LINE id,
-- kept out of lists/counts/notifications and removed by "ล้างข้อมูลทดสอบ".

alter table public.parents add column if not exists is_test boolean not null default false;
alter table public.students add column if not exists is_test boolean not null default false;
alter table public.makeup_classes add column if not exists is_test boolean not null default false;
alter table vex.practices add column if not exists is_test boolean not null default false;

create index if not exists parents_test_idx on public.parents (id) where is_test;
create index if not exists students_test_idx on public.students (parent_id) where is_test;
create index if not exists makeup_classes_test_idx on public.makeup_classes (student_id) where is_test;
create index if not exists practices_test_idx on vex.practices (team_id) where is_test;

-- A test leave can never be scheduled → it never reaches timetables, room/teacher availability,
-- teacher schedules or reminders (those only read scheduled/completed makeups).
alter table public.makeup_classes drop constraint if exists makeup_classes_test_pending_only;
alter table public.makeup_classes add constraint makeup_classes_test_pending_only
  check (not is_test or status in ('pending', 'cancelled'));

-- Test family has no LINE id → never gets a parent notification. Readers of pending leaves by
-- schedule (dashboard counts, teacher digest "ลา", shift preview) and phone lookups skip is_test:
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result JSON;
  v_today DATE := CURRENT_DATE;
  v_total_students BIGINT;
  v_total_classes BIGINT;
  v_today_classes BIGINT;
  v_upcoming_makeups BIGINT;
  v_pending_makeups BIGINT;
  v_upcoming_trials BIGINT;
BEGIN
  -- Total students
  SELECT COUNT(*) INTO v_total_students FROM students WHERE NOT is_test;

  -- Active classes (published or started)
  IF p_branch_id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_total_classes
    FROM classes
    WHERE status IN ('published', 'started') AND branch_id = p_branch_id;
  ELSE
    SELECT COUNT(*) INTO v_total_classes
    FROM classes
    WHERE status IN ('published', 'started');
  END IF;

  -- Today's classes (distinct classes with schedules today)
  IF p_branch_id IS NOT NULL THEN
    SELECT COUNT(DISTINCT cs.class_id) INTO v_today_classes
    FROM class_schedules cs
    JOIN classes c ON c.id = cs.class_id
    WHERE cs.session_date = v_today
      AND c.status IN ('published', 'started')
      AND c.branch_id = p_branch_id
      AND cs.status NOT IN ('cancelled');
  ELSE
    SELECT COUNT(DISTINCT cs.class_id) INTO v_today_classes
    FROM class_schedules cs
    JOIN classes c ON c.id = cs.class_id
    WHERE cs.session_date = v_today
      AND c.status IN ('published', 'started')
      AND cs.status NOT IN ('cancelled');
  END IF;

  -- Makeup stats
  IF p_branch_id IS NOT NULL THEN
    SELECT
      COALESCE(SUM(CASE WHEN mc.status = 'pending' THEN 1 ELSE 0 END), 0),
      COALESCE(SUM(CASE WHEN mc.status = 'scheduled' AND mc.makeup_date >= v_today THEN 1 ELSE 0 END), 0)
    INTO v_pending_makeups, v_upcoming_makeups
    FROM makeup_classes mc
    LEFT JOIN classes c ON c.id = mc.original_class_id
    WHERE mc.status IN ('pending', 'scheduled')
      AND NOT mc.is_test
      AND COALESCE(mc.makeup_branch_id, c.branch_id) = p_branch_id;
  ELSE
    SELECT
      COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0),
      COALESCE(SUM(CASE WHEN status = 'scheduled' AND makeup_date >= v_today THEN 1 ELSE 0 END), 0)
    INTO v_pending_makeups, v_upcoming_makeups
    FROM makeup_classes
    WHERE status IN ('pending', 'scheduled') AND NOT is_test;
  END IF;

  -- Upcoming trials
  IF p_branch_id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_upcoming_trials
    FROM trial_sessions
    WHERE status = 'scheduled'
      AND scheduled_date >= v_today
      AND branch_id = p_branch_id;
  ELSE
    SELECT COUNT(*) INTO v_upcoming_trials
    FROM trial_sessions
    WHERE status = 'scheduled'
      AND scheduled_date >= v_today;
  END IF;

  result := json_build_object(
    'totalStudents', v_total_students,
    'totalClasses', v_total_classes,
    'activeClasses', v_total_classes,
    'todayClasses', v_today_classes,
    'upcomingMakeups', v_upcoming_makeups,
    'pendingMakeups', v_pending_makeups,
    'upcomingTrials', v_upcoming_trials
  );

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_teacher_daily_digest(p_date date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  with sched as (
    select
      s.id as schedule_id,
      coalesce(s.actual_teacher_id, c.teacher_id) as teacher_id,
      c.id as class_id,
      c.name as class_name,
      c.start_time,
      c.end_time,
      s.session_number,
      c.total_sessions,
      subj.name as subject_name,
      b.name as branch_name,
      r.name as room_name
    from class_schedules s
    join classes c on c.id = s.class_id
    left join subjects subj on subj.id = c.subject_id
    left join branches b on b.id = c.branch_id
    left join rooms r on r.id = coalesce(s.actual_room_id, c.room_id)
    where s.session_date = p_date
      and s.status = 'scheduled'
      and c.status = 'started'
      and not (
        c.pause_from is not null
        and p_date >= c.pause_from
        and (c.pause_to is null or p_date <= c.pause_to)
      )
  ),
  enrolled as (
    select sch.schedule_id, count(*)::int as total
    from sched sch
    join enrollments e on e.class_id = sch.class_id and e.status = 'active'
    group by sch.schedule_id
  ),
  leaves as (
    select
      mc.original_schedule_id as schedule_id,
      jsonb_agg(coalesce(st.nickname, st.name) order by coalesce(st.nickname, st.name)) as names
    from makeup_classes mc
    join students st on st.id = mc.student_id
    where mc.status in ('pending', 'scheduled')
      and not mc.is_test
      and mc.original_schedule_id in (select schedule_id from sched)
    group by mc.original_schedule_id
  ),
  class_items as (
    select
      sch.teacher_id,
      'class'::text as type,
      sch.start_time,
      sch.end_time,
      sch.class_name,
      sch.subject_name,
      sch.session_number,
      sch.total_sessions,
      sch.branch_name,
      sch.room_name,
      coalesce(en.total, 0) as student_count,
      coalesce(lv.names, '[]'::jsonb) as leave_names,
      null::text as student_name
    from sched sch
    left join enrolled en on en.schedule_id = sch.schedule_id
    left join leaves lv on lv.schedule_id = sch.schedule_id
  ),
  makeup_items as (
    select
      mc.makeup_teacher_id as teacher_id,
      'makeup'::text as type,
      mc.makeup_start_time as start_time,
      mc.makeup_end_time as end_time,
      coalesce(oc.name, 'เรียนชดเชย')::text as class_name,
      coalesce(subj.name, 'เรียนชดเชย')::text as subject_name,
      ocs.session_number,
      oc.total_sessions,
      b.name as branch_name,
      r.name as room_name,
      1 as student_count,
      '[]'::jsonb as leave_names,
      coalesce(st.nickname, st.name)::text as student_name
    from makeup_classes mc
    left join classes oc on oc.id = mc.original_class_id
    left join subjects subj on subj.id = oc.subject_id
    left join class_schedules ocs on ocs.id = mc.original_schedule_id
    left join branches b on b.id = mc.makeup_branch_id
    left join rooms r on r.id = mc.makeup_room_id
    left join students st on st.id = mc.student_id
    where mc.makeup_date = p_date
      and mc.status = 'scheduled'
      and mc.makeup_teacher_id is not null
  ),
  trial_items as (
    select
      ts.teacher_id,
      'trial'::text as type,
      ts.start_time,
      ts.end_time,
      'ทดลองเรียน'::text as class_name,
      coalesce(subj.name, 'ทดลองเรียน')::text as subject_name,
      null::int as session_number,
      null::int as total_sessions,
      b.name as branch_name,
      coalesce(r.name, ts.room_name) as room_name,
      1 as student_count,
      '[]'::jsonb as leave_names,
      ts.student_name::text as student_name
    from trial_sessions ts
    left join subjects subj on subj.id = ts.subject_id
    left join branches b on b.id = ts.branch_id
    left join rooms r on r.id = ts.room_id
    where ts.scheduled_date = p_date
      and ts.status = 'scheduled'
      and ts.teacher_id is not null
  ),
  -- ซ้อม VEX ของทีมที่ครูคนนั้นดูแล — รวมมาไว้ในข้อความเดียวกับตารางสอน
  -- (เดิมส่งแยกอีกข้อความจาก cron Part 6) หนึ่งรายการ = ทีม+ช่วงเวลา พร้อมชื่อเด็กทุกคน
  practice_items as (
    select
      vt.coach_teacher_id as teacher_id,
      'practice'::text as type,
      p.start_time,
      p.end_time,
      ('ทีม ' || vt.team_number)::text as class_name,
      'ซ้อม VEX'::text as subject_name,
      null::int as session_number,
      null::int as total_sessions,
      b.name as branch_name,
      null::text as room_name,
      count(*)::int as student_count,
      '[]'::jsonb as leave_names,
      string_agg(coalesce(k.nickname, ''), ', ' order by k.nickname)::text as student_name
    from vex.practices p
    join vex.teams vt on vt.id = p.team_id
    left join vex.kids k on k.id = p.kid_id
    left join branches b on b.id = vt.branch_id
    where p.practice_date = p_date
      and p.status = 'approved'
      and not p.is_test
      and vt.coach_teacher_id is not null
    group by vt.coach_teacher_id, p.start_time, p.end_time, vt.team_number, b.name
  ),
  all_items as (
    select * from class_items
    union all select * from makeup_items
    union all select * from trial_items
    union all select * from practice_items
  )
  select coalesce(jsonb_agg(row_to_json(d)::jsonb order by d.teacher_name), '[]'::jsonb)
  from (
    select
      t.id as teacher_id,
      coalesce(t.nickname, t.name) as teacher_name,
      t.line_user_id,
      jsonb_agg(
        jsonb_build_object(
          'type', i.type,
          'startTime', i.start_time,
          'endTime', i.end_time,
          'className', i.class_name,
          'subjectName', i.subject_name,
          'sessionNumber', i.session_number,
          'totalSessions', i.total_sessions,
          'branchName', i.branch_name,
          'roomName', i.room_name,
          'studentCount', i.student_count,
          'leaveNames', i.leave_names,
          'studentName', i.student_name
        )
        order by i.start_time
      ) as classes
    from all_items i
    join teachers t on t.id = i.teacher_id
    where t.is_active = true
      and t.line_user_id ~ '^U[0-9a-f]{32}$'
    group by t.id, t.nickname, t.name, t.line_user_id
  ) d;
$function$;

CREATE OR REPLACE FUNCTION public.get_reschedule_preview()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result json;
BEGIN
  SELECT json_build_object(
    'classes', COALESCE((
      SELECT json_agg(row_to_json(c) ORDER BY c.name)
      FROM (
        SELECT id, name, code, branch_id, start_date, end_date,
               days_of_week, total_sessions, status
        FROM classes
        WHERE status IN ('published', 'started')
      ) c
    ), '[]'::json),
    'schedules', COALESCE((
      SELECT json_agg(row_to_json(s))
      FROM (
        SELECT cs.id, cs.class_id, cs.session_date::text as session_date,
               cs.session_number, cs.status
        FROM class_schedules cs
        INNER JOIN classes cl ON cl.id = cs.class_id
        WHERE cl.status IN ('published', 'started')
        ORDER BY cs.class_id, cs.session_date
      ) s
    ), '[]'::json),
    'makeup_refs', COALESCE((
      SELECT json_agg(row_to_json(m))
      FROM (
        SELECT mc.original_class_id, mc.original_schedule_id
        FROM makeup_classes mc
        INNER JOIN classes cl ON cl.id = mc.original_class_id
        WHERE cl.status IN ('published', 'started')
          AND NOT mc.is_test
      ) m
    ), '[]'::json),
    'holidays', COALESCE((
      SELECT json_agg(row_to_json(h))
      FROM (
        SELECT id, name, date::text as date, type, branches
        FROM holidays
        ORDER BY date
      ) h
    ), '[]'::json)
  ) INTO result;

  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_trial_followups(p_branch_ids uuid[] DEFAULT NULL::uuid[], p_days integer DEFAULT 120)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with today as (select (now() at time zone 'Asia/Bangkok')::date as d),
fam as (
  select regexp_replace(p.phone, '\D', '', 'g') as ph,
         (e.enrolled_at at time zone 'Asia/Bangkok')::date as d
  from enrollments e join parents p on p.id = e.parent_id
  where e.status <> 'dropped' and coalesce(p.phone, '') <> ''
),
candidates as (
  select ts.*, tb.parent_name, tb.parent_phone, tb.contact_note, tb.source,
         regexp_replace(tb.parent_phone, '\D', '', 'g') as ph,
         lower(trim(ts.student_name)) as child_key
  from trial_sessions ts
  join trial_bookings tb on tb.id = ts.booking_id, today
  where ts.status = 'attended'
    and not coalesce(ts.converted, false)
    and tb.status not in ('cancelled', 'converted')
    and (p_branch_ids is null or ts.branch_id = any (p_branch_ids))
    and ts.scheduled_date >= today.d - coalesce(p_days, 120)
),
open_trials as (
  select c.* from candidates c
  where not exists (select 1 from fam f where f.ph = c.ph and f.d >= c.scheduled_date)
),
t as (
  select distinct on (booking_id, child_key) o.*,
         count(*) over (partition by booking_id, child_key) as trial_count
  from open_trials o
  order by booking_id, child_key, scheduled_date desc
)
select coalesce(jsonb_agg(jsonb_build_object(
  'sessionId', t.id,
  'bookingId', t.booking_id,
  'parentName', t.parent_name,
  'parentPhone', t.parent_phone,
  'parentId', (select p.id from parents p where not p.is_test and t.ph <> '' and regexp_replace(p.phone, '\D', '', 'g') = t.ph order by p.created_at limit 1),
  'studentName', t.student_name,
  'subject', trim(s.name), 'subjectColor', s.color,
  'branchId', t.branch_id,
  'branchName', b.name,
  'teacher', coalesce(te.nickname, te.name),
  'trialDate', to_char(t.scheduled_date, 'YYYY-MM-DD'),
  'trialCount', t.trial_count,
  'daysAgo', (select d from today) - t.scheduled_date,
  'interestedLevel', t.interested_level,
  'feedback', nullif(trim(coalesce(t.feedback, '')), ''),
  'contactNote', nullif(trim(coalesce(t.contact_note, '')), ''),
  'source', t.source,
  'existingCustomer', exists (select 1 from fam f where f.ph = t.ph and f.d < t.scheduled_date),
  'episode', t.id::text
) || public.followup_json('trial', t.id, t.id::text)
order by t.scheduled_date desc), '[]'::jsonb)
from t
join subjects s on s.id = t.subject_id
join branches b on b.id = t.branch_id
left join teachers te on te.id = t.teacher_id;
$function$;

-- Test-mode copies of get_liff_schedule / get_liff_makeup: the sample family has no enrollments,
-- so the admin test route passes "virtual" enrollments (p_enrolls = [{student_id, class_id}]) on real
-- classes; only is_test leaves are read. Same output shape → same TS presenters as the LIFF pages.
create or replace function public.form_test_liff_schedule(p_enrolls jsonb, p_start date, p_end date)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_student_ids uuid[];
  v_students jsonb; v_sessions jsonb; v_makeups jsonb; v_stats jsonb;
begin
  select array_agg(distinct e.student_id) into v_student_ids
    from jsonb_to_recordset(p_enrolls) as e(student_id uuid, class_id uuid);
  if v_student_ids is null then
    return jsonb_build_object('students','[]'::jsonb,'sessions','[]'::jsonb,'makeups','[]'::jsonb,'stats','[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'nickname',nickname,'profileImage',profile_image)),'[]'::jsonb)
    into v_students from students where id = any(v_student_ids) and is_test;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_sessions from (
    select
      e.student_id as "studentId",
      s.name as "studentName", s.nickname as "studentNickname",
      c.id as "classId", c.name as "className",
      su.name as "subjectName", su.color as "subjectColor",
      coalesce(t.nickname, t.name) as "teacherName",
      nullif(t.profile_image, '') as "teacherImage",
      b.name as "branchName", r.name as "roomName",
      c.start_time as "startTime", c.end_time as "endTime",
      cs.id as "scheduleId", cs.session_number as "sessionNumber",
      cs.session_date as "sessionDate", cs.status as "scheduleStatus",
      null::text as "attendanceStatus",
      (mk.id is not null) as "hasMakeup", mk.id as "makeupId",
      mk.requested_via as "makeupRequestedVia",
      mk.status as "makeupStatus", mk.makeup_date as "makeupDate",
      mk.makeup_start_time as "makeupStartTime", mk.makeup_end_time as "makeupEndTime"
    from jsonb_to_recordset(p_enrolls) as e(student_id uuid, class_id uuid)
    join students s on s.id = e.student_id and s.is_test
    join classes c on c.id = e.class_id
    join class_schedules cs on cs.class_id = c.id
    left join subjects su on su.id = c.subject_id
    left join teachers t on t.id = c.teacher_id
    left join branches b on b.id = c.branch_id
    left join rooms r on r.id = c.room_id
    left join makeup_classes mk on mk.original_class_id = c.id and mk.original_schedule_id = cs.id
         and mk.student_id = e.student_id and mk.status <> 'cancelled' and mk.is_test
    where c.status not in ('draft','cancelled')
      and cs.session_date >= p_start and cs.session_date <= p_end
      and cs.status <> 'cancelled'
  ) x;

  v_makeups := '[]'::jsonb; -- test leaves are never scheduled (makeup_classes_test_pending_only)

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_stats from (
    select sid as "studentId",
      coalesce(sc.total,0) as "totalClasses",
      coalesce(sc.completed,0) as "completedClasses",
      coalesce(sc.upcoming,0) as "upcomingClasses",
      0 as "makeupClasses"
    from unnest(v_student_ids) as sid
    left join lateral (
      select count(*) as total,
        count(*) filter (where cs.session_date < current_date or cs.status = 'completed') as completed,
        count(*) filter (where not (cs.session_date < current_date or cs.status = 'completed')) as upcoming
      from jsonb_to_recordset(p_enrolls) as e(student_id uuid, class_id uuid)
      join classes c on c.id = e.class_id
      join class_schedules cs on cs.class_id = c.id
      where e.student_id = sid and c.status not in ('draft','cancelled') and cs.status <> 'cancelled'
    ) sc on true
  ) x;

  return jsonb_build_object('students',v_students,'sessions',v_sessions,'makeups',v_makeups,'stats',v_stats);
end;
$function$;

create or replace function public.form_test_liff_makeup(p_enrolls jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_ids uuid[];
  v_students jsonb; v_makeups jsonb; v_enrollments jsonb;
begin
  select array_agg(distinct e.student_id) into v_ids
    from jsonb_to_recordset(p_enrolls) as e(student_id uuid, class_id uuid);
  if v_ids is null then
    return jsonb_build_object('students','[]'::jsonb,'makeups','[]'::jsonb,'enrollments','[]'::jsonb,'absences','[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'nickname',nickname)),'[]'::jsonb)
    into v_students from students where id = any(v_ids) and is_test;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_makeups from (
    select m.id, m.student_id as "studentId",
      m.original_class_id as "originalClassId", m.original_schedule_id as "originalScheduleId",
      m.original_session_number as "originalSessionNumber", m.original_session_date as "originalSessionDate",
      m.status, m.type, m.requested_by as "requestedBy", m.reason,
      m.requested_via as "requestedVia", m.requested_by_name as "requestedByName",
      m.requested_by_role as "requestedByRole",
      m.counts_toward_quota as "countsTowardQuota",
      null::jsonb as "makeupSchedule", null::text as "makeupBranchName", null::text as "makeupRoomName",
      null::jsonb as "makeupTeacher", null::jsonb as attendance
    from makeup_classes m
    where m.student_id = any(v_ids) and m.is_test
    order by m.original_session_date asc nulls last
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_enrollments from (
    select e.student_id as "studentId", e.class_id as "classId",
      c.name as "className", coalesce(su.name,'') as "subjectName", su.color as "subjectColor"
    from jsonb_to_recordset(p_enrolls) as e(student_id uuid, class_id uuid)
    join classes c on c.id = e.class_id
    left join subjects su on su.id = c.subject_id
  ) x;

  return jsonb_build_object('students',v_students,'makeups',v_makeups,'enrollments',v_enrollments,'absences','[]'::jsonb);
end;
$function$;

revoke all on function public.form_test_liff_schedule(jsonb, date, date) from public, anon, authenticated;
revoke all on function public.form_test_liff_makeup(jsonb) from public, anon, authenticated;
grant execute on function public.form_test_liff_schedule(jsonb, date, date) to service_role;
grant execute on function public.form_test_liff_makeup(jsonb) to service_role;
