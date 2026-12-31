-- Holidays vs. sessions already booked (owner, 31 Dec 2026)
-- 1) class reminders + teacher digest skip sessions that fall on a holiday of that branch
-- 2) one definition of "move the sessions off the holidays", used for preview and apply
-- Server only (service role): called from /api/admin/holidays/session-moves.

create or replace function public.is_branch_holiday(p_date date, p_branch_id uuid)
returns boolean language sql stable set search_path = public as $$
  select exists (
    select 1 from holidays h
    where h.date = p_date and (h.type = 'national' or p_branch_id = any(h.branches))
  );
$$;
revoke execute on function public.is_branch_holiday(date, uuid) from public, anon;
grant execute on function public.is_branch_holiday(date, uuid) to authenticated, service_role;

-- Every session that has to change date because the class has a session on a holiday.
-- The holiday slots drop out, the remaining booked dates are kept as they are (gaps and
-- one-off dates survive) and the missing slots are added after the last session, on the
-- class's weekdays, skipping holidays. blocked = must be arranged by hand.
create or replace function public.holiday_session_moves(p_from date)
returns table (
  class_id uuid, class_name text, subject_name text, branch_id uuid, class_status text,
  schedule_id uuid, session_number int, old_date date, new_date date,
  start_time time, end_time time, old_is_holiday boolean, blocked text, clash boolean
)
language sql stable security definer set search_path = public as $$
  with hit as (
    select c.id, min(s.session_date) as first_hol
    from classes c join class_schedules s on s.class_id = c.id
    where c.status in ('started', 'published') and s.status = 'scheduled'
      and s.session_date >= p_from and is_branch_holiday(s.session_date, c.branch_id)
    group by c.id
  ),
  sess as (
    select s.*, h.first_hol, c.branch_id, c.days_of_week, c.start_time, c.end_time, c.room_id, c.teacher_id,
      is_branch_holiday(s.session_date, c.branch_id) as hol,
      row_number() over (partition by s.class_id order by s.session_date, s.session_number) as k,
      max(s.session_date) over (partition by s.class_id) as last_date
    from hit h join classes c on c.id = h.id join class_schedules s on s.class_id = h.id
    where s.status = 'scheduled' and s.session_date >= h.first_hol
  ),
  slots as (
    select x.class_id, x.d, row_number() over (partition by x.class_id order by x.d) as k from (
      select class_id, session_date as d from sess where not hol
      union
      select t.class_id, g::date from (select distinct class_id, branch_id, days_of_week, last_date from sess) t
      cross join lateral generate_series(t.last_date + 1, t.last_date + 400, interval '1 day') g
      where extract(dow from g)::int = any(t.days_of_week) and not is_branch_holiday(g::date, t.branch_id)
    ) x
  ),
  blocks as (
    select s.class_id,
      case
        when bool_or(exists (select 1 from makeup_classes m where m.original_schedule_id = s.id and m.status <> 'cancelled'))
          then 'มีใบลาหรือเรียนชดเชยผูกกับคาบ'
        when bool_or(exists (select 1 from attendance a where a.schedule_id = s.id))
          then 'มีการเช็คชื่อในคาบที่ต้องเลื่อน'
        when count(distinct (s.actual_teacher_id, s.actual_room_id, s.actual_start_time, s.actual_end_time)::text) > 1
          then 'มีคาบที่เปลี่ยนครู ห้อง หรือเวลาเฉพาะวัน'
      end as reason
    from sess s group by s.class_id
  ),
  moves as (
    select s.*, sl.d as new_date from sess s join slots sl on sl.class_id = s.class_id and sl.k = s.k
    where sl.d <> s.session_date
  )
  select m.class_id, c.name::text, trim(subj.name)::text, m.branch_id, c.status::text,
    m.id, m.session_number, m.session_date, m.new_date,
    coalesce(m.actual_start_time, m.start_time), coalesce(m.actual_end_time, m.end_time), m.hol, b.reason,
    -- room/teacher already used at that time on the new date by something that stays there
    exists (
      select 1 from class_schedules o join classes oc on oc.id = o.class_id
      left join moves om on om.id = o.id
      where o.class_id <> m.class_id and o.status <> 'cancelled' and oc.status in ('started', 'published')
        and coalesce(om.new_date, o.session_date) = m.new_date
        and coalesce(o.actual_start_time, oc.start_time) < coalesce(m.actual_end_time, m.end_time)
        and coalesce(o.actual_end_time, oc.end_time) > coalesce(m.actual_start_time, m.start_time)
        and (coalesce(o.actual_room_id, oc.room_id) = coalesce(m.actual_room_id, m.room_id)
          or coalesce(o.actual_teacher_id, oc.teacher_id) = coalesce(m.actual_teacher_id, m.teacher_id))
    ) or exists (
      select 1 from makeup_classes k where k.status = 'scheduled' and k.makeup_date = m.new_date
        and k.makeup_start_time < coalesce(m.actual_end_time, m.end_time)
        and k.makeup_end_time > coalesce(m.actual_start_time, m.start_time)
        and (k.makeup_room_id = coalesce(m.actual_room_id, m.room_id) or k.makeup_teacher_id = coalesce(m.actual_teacher_id, m.teacher_id))
    ) or exists (
      select 1 from trial_sessions t where t.status = 'scheduled' and t.scheduled_date = m.new_date
        and t.start_time < coalesce(m.actual_end_time, m.end_time)
        and t.end_time > coalesce(m.actual_start_time, m.start_time)
        and (t.room_id = coalesce(m.actual_room_id, m.room_id) or t.teacher_id = coalesce(m.actual_teacher_id, m.teacher_id))
    )
  from moves m
  join classes c on c.id = m.class_id
  join blocks b on b.class_id = m.class_id
  left join subjects subj on subj.id = c.subject_id
  order by c.name, m.class_id, m.session_date;
$$;

-- Move the chosen classes in one transaction. Rows keep their id and session number.
create or replace function public.apply_holiday_session_moves(p_from date, p_class_ids uuid[])
returns uuid[] language plpgsql security definer set search_path = public as $$
declare v_done uuid[];
begin
  perform pg_advisory_xact_lock(hashtext('apply_holiday_session_moves'));
  with plan as materialized (
    select * from holiday_session_moves(p_from) hm where hm.class_id = any(p_class_ids) and hm.blocked is null
  ),
  upd as (
    update class_schedules s set session_date = p.new_date from plan p where s.id = p.schedule_id
    returning s.class_id
  )
  select array_agg(distinct u.class_id) into v_done from upd u;

  update classes c set end_date = x.last_date
  from (select s.class_id, max(s.session_date) as last_date from class_schedules s
        where s.class_id = any(coalesce(v_done, '{}')) and s.status <> 'cancelled' group by s.class_id) x
  where c.id = x.class_id;
  return coalesce(v_done, '{}');
end $$;

-- Who to tell after a move: one row per family, every LINE recipient, each child's next lesson.
create or replace function public.get_class_move_families(p_class_ids uuid[], p_from date)
returns table (parent_id uuid, line_ids text[], lessons jsonb)
language sql stable security definer set search_path = public as $$
  select p.id,
    array(select distinct x from (
      select p.line_user_id::text as x
      union all select r.line_user_id::text from parent_line_recipients r where r.parent_id = p.id and r.is_active
    ) l where x ~ '^U[0-9a-f]{32}$'),
    jsonb_agg(jsonb_build_object(
      'classId', c.id, 'branchId', c.branch_id,
      'student', coalesce(nullif(trim(st.nickname), ''), st.name), 'subject', trim(subj.name),
      'date', n.session_date, 'startTime', left(coalesce(n.actual_start_time, c.start_time)::text, 5),
      'endTime', left(coalesce(n.actual_end_time, c.end_time)::text, 5), 'endDate', c.end_date
    ) order by st.birthdate, st.id, n.session_date, c.start_time)
  from enrollments e
  join classes c on c.id = e.class_id
  join students st on st.id = e.student_id
  join parents p on p.id = st.parent_id
  left join subjects subj on subj.id = c.subject_id
  join lateral (
    select s.* from class_schedules s where s.class_id = c.id and s.status = 'scheduled' and s.session_date >= p_from
      and not is_branch_holiday(s.session_date, c.branch_id)
    order by s.session_date limit 1
  ) n on true
  where e.class_id = any(p_class_ids) and e.status = 'active'
  group by p.id, p.line_user_id;
$$;

revoke execute on function public.holiday_session_moves(date) from public, anon, authenticated;
revoke execute on function public.apply_holiday_session_moves(date, uuid[]) from public, anon, authenticated;
revoke execute on function public.get_class_move_families(uuid[], date) from public, anon, authenticated;
grant execute on function public.holiday_session_moves(date) to service_role;
grant execute on function public.apply_holiday_session_moves(date, uuid[]) to service_role;
grant execute on function public.get_class_move_families(uuid[], date) to service_role;

-- get_class_reminders: live definition + the holiday check
CREATE OR REPLACE FUNCTION public.get_class_reminders(p_date date)
 RETURNS TABLE(schedule_id uuid, session_date date, session_number integer, class_id uuid, class_name character varying, start_time time without time zone, end_time time without time zone, subject_name character varying, teacher_name character varying, teacher_nickname character varying, branch_name character varying, room_name character varying, student_id uuid, student_name character varying, student_nickname character varying, parent_id uuid, line_user_id character varying)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    s.id            as schedule_id,
    s.session_date,
    s.session_number,
    c.id            as class_id,
    c.name          as class_name,
    c.start_time,
    c.end_time,
    subj.name       as subject_name,
    t.name          as teacher_name,
    t.nickname      as teacher_nickname,
    b.name          as branch_name,
    r.name          as room_name,
    st.id           as student_id,
    st.name         as student_name,
    st.nickname     as student_nickname,
    p.id            as parent_id,
    p.line_user_id
  from class_schedules s
  join classes c      on c.id = s.class_id
  join enrollments e  on e.class_id = c.id and e.status = 'active'
  join students st    on st.id = e.student_id
  join parents p      on p.id = st.parent_id
  left join subjects subj on subj.id = c.subject_id
  left join teachers t    on t.id = coalesce(s.actual_teacher_id, c.teacher_id)
  left join branches b    on b.id = c.branch_id
  left join rooms r       on r.id = coalesce(s.actual_room_id, c.room_id)
  where s.session_date = p_date
    and s.status = 'scheduled'
    and c.status = 'started'
    and not is_branch_holiday(s.session_date, c.branch_id)
    and not (
      c.pause_from is not null
      and p_date >= c.pause_from
      and (c.pause_to is null or p_date <= c.pause_to)
    )
    and not exists (
      select 1 from makeup_classes mc
      where mc.original_schedule_id = s.id
        and mc.student_id = st.id
        and mc.status in ('pending', 'scheduled')
    )
    and not exists (
      select 1 from attendance a
      where a.schedule_id = s.id
        and a.student_id = st.id
        and a.status in ('absent', 'leave', 'sick')
    )
    and p.line_user_id is not null
  order by c.name, st.name;
$function$;

-- get_teacher_daily_digest: live definition + the holiday check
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
      and not is_branch_holiday(s.session_date, c.branch_id)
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


notify pgrst, 'reload schema';
