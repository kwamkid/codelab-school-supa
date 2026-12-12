-- Close RPCs that leaked staff/children data to anyone holding the public anon key
-- (found 2026-12-12: get_upcoming_birthdays returned kids' full names + birthdays,
--  get_admin_users_with_last_login returned all staff emails, with only the anon key).
--
-- 1) Functions only server routes call (service role)  → revoke from anon + authenticated.
-- 2) Functions the admin browser calls (signed-in staff) → revoke from anon,
--    and assert_staff() at the top: a signed-in non-staff Google account gets 42501.
-- 3) Kept open on purpose: RLS helpers (is_admin, is_super_admin, get_admin_branch_ids,
--    admin_has_branch_access, get_parent_id_from_line) and the teacher list the LIFF
--    trial form reads (get_active_teachers_with_avatar, get_teacher_with_avatar).

create or replace function public.assert_staff()
returns void
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not coalesce(public.is_staff(), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;
revoke all on function public.assert_staff() from public, anon;
grant execute on function public.assert_staff() to authenticated, service_role;

-- ── 1) server-only ──
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'get_class_reminders','get_teacher_monthly_report','get_vex_team_report','get_weekly_timetable',
      'get_teacher_daily_schedule','increment_event_view','increment_short_link_click',
      'chat_pending_refresh','chat_pending_trg')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ── 2) staff browser calls: guard + no anon ──
-- check_availability
CREATE OR REPLACE FUNCTION public.check_availability(p_check_date date, p_start_time text, p_end_time text, p_branch_id uuid, p_room_id uuid, p_teacher_id uuid, p_exclude_id uuid DEFAULT NULL::uuid, p_exclude_type text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_result JSONB := '[]'::JSONB;
  v_day_of_week INT;
  v_start TIME;
  v_end TIME;
  v_room_name TEXT;
  rec RECORD;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  v_start := p_start_time::TIME;
  v_end := p_end_time::TIME;
  v_day_of_week := EXTRACT(DOW FROM p_check_date)::INT;
  SELECT name INTO v_room_name FROM rooms WHERE id = p_room_id;

  -- 1. Holidays
  FOR rec IN
    SELECT h.name FROM holidays h
    WHERE h.date = p_check_date
      AND (h.type = 'national' OR p_branch_id = ANY(h.branches))
    LIMIT 1
  LOOP
    v_result := v_result || jsonb_build_object(
      'type','holiday','conflict_type','holiday',
      'message','วันที่เลือกเป็นวันหยุด ('||COALESCE(rec.name,'วันหยุด')||')',
      'conflict_name',COALESCE(rec.name,'วันหยุด'),'conflict_time','');
  END LOOP;

  -- 2. Room: classes
  FOR rec IN
    SELECT DISTINCT ON (c.id) c.name, cs.session_number,
      SUBSTRING(c.start_time::TEXT,1,5) AS st, SUBSTRING(c.end_time::TEXT,1,5) AS et
    FROM classes c JOIN class_schedules cs ON cs.class_id = c.id
    WHERE c.branch_id = p_branch_id AND c.room_id = p_room_id
      AND c.status IN ('published','started') AND v_day_of_week = ANY(c.days_of_week)
      AND c.start_date <= p_check_date AND c.end_date >= p_check_date
      AND cs.session_date = p_check_date AND cs.status != 'cancelled'
      AND NOT (p_exclude_type = 'class' AND c.id = p_exclude_id)
      AND v_start < c.end_time AND v_end > c.start_time
    ORDER BY c.id
  LOOP
    v_result := v_result || jsonb_build_object('type','room_conflict','conflict_type','class',
      'message','ห้อง '||COALESCE(v_room_name,'')||' ไม่ว่าง - '||rec.name||' ครั้งที่ '||COALESCE(rec.session_number::TEXT,'?')||' เวลา '||rec.st||'-'||rec.et,
      'conflict_name',rec.name,'conflict_time',rec.st||'-'||rec.et);
  END LOOP;

  -- 3. Room: makeup
  IF p_exclude_type IS DISTINCT FROM 'makeup' THEN
    FOR rec IN
      SELECT COALESCE(m.student_nickname,m.student_name,'นักเรียน') AS sn,
        SUBSTRING(m.makeup_start_time::TEXT,1,5) AS st, SUBSTRING(m.makeup_end_time::TEXT,1,5) AS et
      FROM makeup_classes m
      WHERE m.status='scheduled' AND m.makeup_branch_id=p_branch_id AND m.makeup_room_id=p_room_id
        AND m.makeup_date=p_check_date AND (p_exclude_id IS NULL OR m.id!=p_exclude_id)
        AND v_start < m.makeup_end_time AND v_end > m.makeup_start_time
    LOOP
      v_result := v_result || jsonb_build_object('type','room_conflict','conflict_type','makeup',
        'message','ห้อง '||COALESCE(v_room_name,'')||' ไม่ว่าง - Makeup ของ '||rec.sn||' เวลา '||rec.st||'-'||rec.et,
        'conflict_name',rec.sn,'conflict_time',rec.st||'-'||rec.et);
    END LOOP;
  END IF;

  -- 4. Room: trial
  IF p_exclude_type IS DISTINCT FROM 'trial' THEN
    FOR rec IN
      SELECT ts.student_name AS sn, SUBSTRING(ts.start_time::TEXT,1,5) AS st, SUBSTRING(ts.end_time::TEXT,1,5) AS et
      FROM trial_sessions ts
      WHERE ts.status='scheduled' AND ts.branch_id=p_branch_id AND ts.room_id=p_room_id
        AND ts.scheduled_date=p_check_date AND (p_exclude_id IS NULL OR ts.id!=p_exclude_id)
        AND v_start < ts.end_time AND v_end > ts.start_time
    LOOP
      v_result := v_result || jsonb_build_object('type','room_conflict','conflict_type','trial',
        'message','ห้อง '||COALESCE(v_room_name,'')||' ไม่ว่าง - ทดลองเรียนของ '||rec.sn||' เวลา '||rec.st||'-'||rec.et,
        'conflict_name',rec.sn,'conflict_time',rec.st||'-'||rec.et);
    END LOOP;
  END IF;

  -- 5. Teacher: classes
  FOR rec IN
    SELECT DISTINCT ON (c.id) c.name, cs.session_number,
      SUBSTRING(c.start_time::TEXT,1,5) AS st, SUBSTRING(c.end_time::TEXT,1,5) AS et
    FROM classes c JOIN class_schedules cs ON cs.class_id = c.id
    WHERE c.teacher_id=p_teacher_id AND c.status IN ('published','started')
      AND v_day_of_week = ANY(c.days_of_week)
      AND c.start_date <= p_check_date AND c.end_date >= p_check_date
      AND cs.session_date=p_check_date AND cs.status!='cancelled'
      AND NOT (p_exclude_type='class' AND c.id=p_exclude_id)
      AND v_start < c.end_time AND v_end > c.start_time
    ORDER BY c.id
  LOOP
    v_result := v_result || jsonb_build_object('type','teacher_conflict','conflict_type','class',
      'message','ครูไม่ว่าง - ติด '||rec.name||' ครั้งที่ '||COALESCE(rec.session_number::TEXT,'?')||' เวลา '||rec.st||'-'||rec.et,
      'conflict_name',rec.name,'conflict_time',rec.st||'-'||rec.et);
  END LOOP;

  -- 6. Teacher: makeup
  IF p_exclude_type IS DISTINCT FROM 'makeup' THEN
    FOR rec IN
      SELECT COALESCE(m.student_nickname,m.student_name,'นักเรียน') AS sn,
        SUBSTRING(m.makeup_start_time::TEXT,1,5) AS st, SUBSTRING(m.makeup_end_time::TEXT,1,5) AS et
      FROM makeup_classes m
      WHERE m.status='scheduled' AND m.makeup_teacher_id=p_teacher_id
        AND m.makeup_date=p_check_date AND (p_exclude_id IS NULL OR m.id!=p_exclude_id)
        AND v_start < m.makeup_end_time AND v_end > m.makeup_start_time
    LOOP
      v_result := v_result || jsonb_build_object('type','teacher_conflict','conflict_type','makeup',
        'message','ครูไม่ว่าง - ติด Makeup ของ '||rec.sn||' เวลา '||rec.st||'-'||rec.et,
        'conflict_name',rec.sn,'conflict_time',rec.st||'-'||rec.et);
    END LOOP;
  END IF;

  -- 7. Teacher: trial
  IF p_exclude_type IS DISTINCT FROM 'trial' THEN
    FOR rec IN
      SELECT ts.student_name AS sn, SUBSTRING(ts.start_time::TEXT,1,5) AS st, SUBSTRING(ts.end_time::TEXT,1,5) AS et
      FROM trial_sessions ts
      WHERE ts.status='scheduled' AND ts.teacher_id=p_teacher_id
        AND ts.scheduled_date=p_check_date AND (p_exclude_id IS NULL OR ts.id!=p_exclude_id)
        AND v_start < ts.end_time AND v_end > ts.start_time
    LOOP
      v_result := v_result || jsonb_build_object('type','teacher_conflict','conflict_type','trial',
        'message','ครูไม่ว่าง - ติดทดลองเรียนของ '||rec.sn||' เวลา '||rec.st||'-'||rec.et,
        'conflict_name',rec.sn,'conflict_time',rec.st||'-'||rec.et);
    END LOOP;
  END IF;

  RETURN v_result;
END;
$function$;

-- check_range_availability
CREATE OR REPLACE FUNCTION public.check_range_availability(p_dates date[], p_start_time text, p_end_time text, p_branch_id uuid, p_room_id uuid, p_teacher_id uuid, p_exclude_class_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_result JSONB := '[]'::JSONB;
  v_start TIME := p_start_time::TIME;
  v_end TIME := p_end_time::TIME;
  v_room_name TEXT;
  d DATE;
  v_dow INT;
  v_day JSONB;
  rec RECORD;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  SELECT name INTO v_room_name FROM rooms WHERE id = p_room_id;

  FOREACH d IN ARRAY p_dates LOOP
    v_day := '[]'::JSONB;
    v_dow := EXTRACT(DOW FROM d)::INT;

    -- Holiday
    SELECT v_day || jsonb_build_object(
      'type', 'holiday',
      'message', 'วันหยุด (' || COALESCE(h.name, 'วันหยุด') || ')',
      'conflict_type', 'holiday',
      'conflict_name', COALESCE(h.name, 'วันหยุด'),
      'conflict_time', ''
    ) INTO v_day
    FROM holidays h
    WHERE h.date = d
      AND (h.type = 'national' OR p_branch_id = ANY(h.branches))
    LIMIT 1;
    IF v_day IS NULL THEN v_day := '[]'::JSONB; END IF;

    -- Room conflict: classes
    FOR rec IN
      SELECT c.name, SUBSTRING(c.start_time::TEXT,1,5) AS st, SUBSTRING(c.end_time::TEXT,1,5) AS et
      FROM classes c JOIN class_schedules cs ON cs.class_id = c.id
      WHERE c.branch_id = p_branch_id AND c.room_id = p_room_id
        AND c.status IN ('published','started')
        AND v_dow = ANY(c.days_of_week)
        AND cs.session_date = d AND cs.status <> 'cancelled'
        AND (p_exclude_class_id IS NULL OR c.id <> p_exclude_class_id)
        AND v_start < c.end_time AND v_end > c.start_time
      GROUP BY c.name, c.start_time, c.end_time
    LOOP
      v_day := v_day || jsonb_build_object(
        'type','room_conflict',
        'message','ห้อง ' || COALESCE(v_room_name,'') || ' ไม่ว่าง - คลาส ' || rec.name || ' ' || rec.st || '-' || rec.et,
        'conflict_type','class','conflict_name',rec.name,'conflict_time',rec.st || '-' || rec.et);
    END LOOP;

    -- Room conflict: makeup
    FOR rec IN
      SELECT COALESCE(s.nickname,s.name,'นักเรียน') AS nm,
        SUBSTRING(m.makeup_start_time::TEXT,1,5) AS st, SUBSTRING(m.makeup_end_time::TEXT,1,5) AS et
      FROM makeup_classes m LEFT JOIN students s ON s.id = m.student_id
      WHERE m.status='scheduled' AND m.makeup_branch_id=p_branch_id AND m.makeup_room_id=p_room_id
        AND m.makeup_date = d AND v_start < m.makeup_end_time AND v_end > m.makeup_start_time
    LOOP
      v_day := v_day || jsonb_build_object(
        'type','room_conflict',
        'message','ห้อง ' || COALESCE(v_room_name,'') || ' มี Makeup ของ ' || rec.nm || ' ' || rec.st || '-' || rec.et,
        'conflict_type','makeup','conflict_name',rec.nm,'conflict_time',rec.st || '-' || rec.et);
    END LOOP;

    -- Room conflict: trial
    FOR rec IN
      SELECT ts.student_name AS nm, SUBSTRING(ts.start_time::TEXT,1,5) AS st, SUBSTRING(ts.end_time::TEXT,1,5) AS et
      FROM trial_sessions ts
      WHERE ts.status='scheduled' AND ts.branch_id=p_branch_id AND ts.room_id=p_room_id
        AND ts.scheduled_date = d AND v_start < ts.end_time AND v_end > ts.start_time
    LOOP
      v_day := v_day || jsonb_build_object(
        'type','room_conflict',
        'message','ห้อง ' || COALESCE(v_room_name,'') || ' มีทดลองเรียนของ ' || rec.nm || ' ' || rec.st || '-' || rec.et,
        'conflict_type','trial','conflict_name',rec.nm,'conflict_time',rec.st || '-' || rec.et);
    END LOOP;

    -- Teacher conflict: classes (honor per-session substitute via actual_teacher_id)
    FOR rec IN
      SELECT c.name, SUBSTRING(c.start_time::TEXT,1,5) AS st, SUBSTRING(c.end_time::TEXT,1,5) AS et
      FROM classes c JOIN class_schedules cs ON cs.class_id = c.id
      WHERE COALESCE(cs.actual_teacher_id, c.teacher_id) = p_teacher_id
        AND c.status IN ('published','started')
        AND cs.session_date = d AND cs.status <> 'cancelled'
        AND (p_exclude_class_id IS NULL OR c.id <> p_exclude_class_id)
        AND v_start < c.end_time AND v_end > c.start_time
      GROUP BY c.name, c.start_time, c.end_time
    LOOP
      v_day := v_day || jsonb_build_object(
        'type','teacher_conflict',
        'message','ครูไม่ว่าง - คลาส ' || rec.name || ' ' || rec.st || '-' || rec.et,
        'conflict_type','class','conflict_name',rec.name,'conflict_time',rec.st || '-' || rec.et);
    END LOOP;

    -- Teacher conflict: makeup
    FOR rec IN
      SELECT COALESCE(s.nickname,s.name,'นักเรียน') AS nm,
        SUBSTRING(m.makeup_start_time::TEXT,1,5) AS st, SUBSTRING(m.makeup_end_time::TEXT,1,5) AS et
      FROM makeup_classes m LEFT JOIN students s ON s.id = m.student_id
      WHERE m.status='scheduled' AND m.makeup_teacher_id=p_teacher_id
        AND m.makeup_date = d AND v_start < m.makeup_end_time AND v_end > m.makeup_start_time
    LOOP
      v_day := v_day || jsonb_build_object(
        'type','teacher_conflict',
        'message','ครูไม่ว่าง - Makeup ของ ' || rec.nm || ' ' || rec.st || '-' || rec.et,
        'conflict_type','makeup','conflict_name',rec.nm,'conflict_time',rec.st || '-' || rec.et);
    END LOOP;

    -- Teacher conflict: trial
    FOR rec IN
      SELECT ts.student_name AS nm, SUBSTRING(ts.start_time::TEXT,1,5) AS st, SUBSTRING(ts.end_time::TEXT,1,5) AS et
      FROM trial_sessions ts
      WHERE ts.status='scheduled' AND ts.teacher_id=p_teacher_id
        AND ts.scheduled_date = d AND v_start < ts.end_time AND v_end > ts.start_time
    LOOP
      v_day := v_day || jsonb_build_object(
        'type','teacher_conflict',
        'message','ครูไม่ว่าง - ทดลองเรียนของ ' || rec.nm || ' ' || rec.st || '-' || rec.et,
        'conflict_type','trial','conflict_name',rec.nm,'conflict_time',rec.st || '-' || rec.et);
    END LOOP;

    -- Only record dates that have at least one conflict
    IF jsonb_array_length(v_day) > 0 THEN
      v_result := v_result || jsonb_build_object('date', to_char(d, 'YYYY-MM-DD'), 'conflicts', v_day);
    END IF;
  END LOOP;

  RETURN v_result;
END;
$function$;

-- get_admin_users_with_last_login
CREATE OR REPLACE FUNCTION public.get_admin_users_with_last_login()
 RETURNS TABLE(id uuid, email text, display_name text, nickname text, role text, branch_ids uuid[], can_manage_users boolean, can_manage_settings boolean, can_view_reports boolean, can_manage_all_branches boolean, is_active boolean, teacher_id uuid, teacher_nickname text, avatar_url text, last_login_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
select public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  SELECT
    au.id, au.email, au.display_name, au.nickname, au.role::text, au.branch_ids,
    au.can_manage_users, au.can_manage_settings, au.can_view_reports,
    au.can_manage_all_branches, au.is_active, au.teacher_id,
    t.nickname AS teacher_nickname,
    COALESCE(
      t.profile_image,
      u.raw_user_meta_data->>'avatar_url',
      u.raw_user_meta_data->>'picture'
    ) AS avatar_url,
    u.last_sign_in_at AS last_login_at,
    au.created_at, au.updated_at
  FROM admin_users au
  LEFT JOIN auth.users u ON lower(u.email) = lower(au.email)
  LEFT JOIN teachers t ON t.id = au.teacher_id
  ORDER BY au.created_at DESC;
$function$;

-- get_class_lookup_data
CREATE OR REPLACE FUNCTION public.get_class_lookup_data(p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result JSON;
  v_branches JSON;
  v_subjects JSON;
  v_teachers JSON;
  v_rooms JSON;
  v_class_stats JSON;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  SELECT COALESCE(json_agg(row_to_json(b)), '[]'::json) INTO v_branches
  FROM (
    SELECT id, name, code FROM branches WHERE is_active = true ORDER BY name
  ) b;

  SELECT COALESCE(json_agg(row_to_json(s)), '[]'::json) INTO v_subjects
  FROM (
    SELECT id, name, code, color, category, level, age_range_min, age_range_max, icon, is_active
    FROM subjects WHERE is_active = true ORDER BY name
  ) s;

  -- ALL teachers (name-resolution map). profile_image falls back to the linked
  -- account's Google avatar so badges show a photo even when none was uploaded.
  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO v_teachers
  FROM (
    SELECT
      t.id, t.name, t.nickname,
      COALESCE(
        t.profile_image,
        u.raw_user_meta_data->>'avatar_url',
        u.raw_user_meta_data->>'picture'
      ) AS profile_image,
      t.specialties, t.available_branches, t.is_active
    FROM teachers t
    LEFT JOIN admin_users au ON au.teacher_id = t.id
    LEFT JOIN auth.users u ON lower(u.email) = lower(au.email)
    ORDER BY t.name
  ) t;

  SELECT COALESCE(json_agg(row_to_json(r)), '[]'::json) INTO v_rooms
  FROM (
    SELECT id, branch_id, name, capacity, is_active
    FROM rooms
    WHERE is_active = true AND (p_branch_id IS NULL OR branch_id = p_branch_id)
    ORDER BY name
  ) r;

  -- Completed-session count per class (for the list's progress bar).
  SELECT COALESCE(json_agg(row_to_json(cs)), '[]'::json) INTO v_class_stats
  FROM (
    SELECT cl.id AS class_id, COUNT(sch.id) AS completed_sessions
    FROM classes cl
    JOIN class_schedules sch ON sch.class_id = cl.id AND sch.status = 'completed'
    WHERE (p_branch_id IS NULL OR cl.branch_id = p_branch_id)
    GROUP BY cl.id
  ) cs;

  result := json_build_object(
    'branches', v_branches, 'subjects', v_subjects,
    'teachers', v_teachers, 'rooms', v_rooms,
    'classStats', v_class_stats
  );
  RETURN result;
END;
$function$;

-- get_daily_timetable
CREATE OR REPLACE FUNCTION public.get_daily_timetable(p_date date, p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result jsonb;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  WITH
  class_events AS (
    SELECT
      cs.id::text AS schedule_id,
      c.id::text AS class_id,
      'class'::text AS event_type,
      s.name::text AS subject_name,
      COALESCE(s.color, '#6B7280')::text AS subject_color,
      c.name::text AS class_name,
      COALESCE(c.code, '')::text AS class_code,
      COALESCE(cs.actual_start_time, c.start_time)::text AS start_time,
      COALESCE(cs.actual_end_time, c.end_time)::text AS end_time,
      c.enrolled_count::integer,
      c.max_students::integer,
      cs.session_number::integer,
      c.total_sessions::integer AS total_sessions,
      cs.status::text AS schedule_status,
      NULL::jsonb AS attendance,
      COALESCE(r.name, '')::text AS room_name,
      COALESCE(r.id, COALESCE(cs.actual_room_id, c.room_id))::text AS room_id,
      COALESCE(t2.nickname, t2.name, '')::text AS teacher_name,
      COALESCE(
        NULLIF(t2.profile_image, ''),
        (SELECT u.raw_user_meta_data->>'avatar_url'
           FROM admin_users au JOIN auth.users u ON lower(u.email) = lower(au.email)
          WHERE au.teacher_id = t2.id
            AND COALESCE(u.raw_user_meta_data->>'avatar_url','') <> ''
          LIMIT 1)
      )::text AS teacher_image,
      b.name::text AS branch_name,
      c.branch_id::text,
      NULL::text AS student_info,
      NULL::text AS extra_info
    FROM class_schedules cs
    JOIN classes c ON c.id = cs.class_id
    JOIN subjects s ON s.id = c.subject_id
    JOIN teachers t2 ON t2.id = COALESCE(cs.actual_teacher_id, c.teacher_id)
    JOIN branches b ON b.id = c.branch_id
    LEFT JOIN rooms r ON r.id = COALESCE(cs.actual_room_id, c.room_id) AND r.branch_id = c.branch_id
    WHERE cs.session_date = p_date
      AND c.status IN ('published', 'started')
      AND cs.status <> 'cancelled'
      AND (p_branch_id IS NULL OR c.branch_id = p_branch_id)
  ),

  makeup_events AS (
    SELECT
      mc.id::text AS schedule_id,
      COALESCE(mc.original_class_id::text, '') AS class_id,
      'makeup'::text AS event_type,
      COALESCE(s.name, 'Makeup')::text AS subject_name,
      '#9333EA'::text AS subject_color,
      COALESCE(oc.name, '')::text AS class_name,
      ''::text AS class_code,
      mc.makeup_start_time::text AS start_time,
      mc.makeup_end_time::text AS end_time,
      NULL::integer AS enrolled_count,
      NULL::integer AS max_students,
      NULL::integer AS session_number,
      NULL::integer AS total_sessions,
      mc.status::text AS schedule_status,
      NULL::jsonb AS attendance,
      COALESCE(r.name, '')::text AS room_name,
      COALESCE(mc.makeup_room_id::text, '') AS room_id,
      COALESCE(t2.nickname, t2.name, '')::text AS teacher_name,
      COALESCE(
        NULLIF(t2.profile_image, ''),
        (SELECT u.raw_user_meta_data->>'avatar_url'
           FROM admin_users au JOIN auth.users u ON lower(u.email) = lower(au.email)
          WHERE au.teacher_id = t2.id
            AND COALESCE(u.raw_user_meta_data->>'avatar_url','') <> ''
          LIMIT 1)
      )::text AS teacher_image,
      b.name::text AS branch_name,
      mc.makeup_branch_id::text AS branch_id,
      COALESCE(st.nickname, st.name, 'ไม่ระบุ')::text AS student_info,
      COALESCE(oc.name, '')::text AS extra_info
    FROM makeup_classes mc
    LEFT JOIN classes oc ON oc.id = mc.original_class_id
    LEFT JOIN subjects s ON s.id = oc.subject_id
    JOIN teachers t2 ON t2.id = mc.makeup_teacher_id
    JOIN branches b ON b.id = mc.makeup_branch_id
    LEFT JOIN rooms r ON r.id = mc.makeup_room_id AND r.branch_id = mc.makeup_branch_id
    LEFT JOIN students st ON st.id = mc.student_id
    WHERE mc.makeup_date = p_date
      AND mc.status IN ('scheduled', 'completed')
      AND (p_branch_id IS NULL OR mc.makeup_branch_id = p_branch_id)
  ),

  trial_events AS (
    SELECT
      ts.id::text AS schedule_id,
      ''::text AS class_id,
      'trial'::text AS event_type,
      COALESCE(s.name, 'ทดลองเรียน')::text AS subject_name,
      '#F97316'::text AS subject_color,
      ''::text AS class_name,
      ''::text AS class_code,
      ts.start_time::text,
      ts.end_time::text,
      NULL::integer AS enrolled_count,
      NULL::integer AS max_students,
      NULL::integer AS session_number,
      NULL::integer AS total_sessions,
      ts.status::text AS schedule_status,
      NULL::jsonb AS attendance,
      COALESCE(r.name, ts.room_name, '')::text AS room_name,
      COALESCE(ts.room_id::text, '') AS room_id,
      COALESCE(t2.nickname, t2.name, '')::text AS teacher_name,
      COALESCE(
        NULLIF(t2.profile_image, ''),
        (SELECT u.raw_user_meta_data->>'avatar_url'
           FROM admin_users au JOIN auth.users u ON lower(u.email) = lower(au.email)
          WHERE au.teacher_id = t2.id
            AND COALESCE(u.raw_user_meta_data->>'avatar_url','') <> ''
          LIMIT 1)
      )::text AS teacher_image,
      b.name::text AS branch_name,
      ts.branch_id::text,
      COALESCE(ts.student_name, '')::text AS student_info,
      COALESCE(s.name, '')::text AS extra_info
    FROM trial_sessions ts
    LEFT JOIN subjects s ON s.id = ts.subject_id
    JOIN teachers t2 ON t2.id = ts.teacher_id
    JOIN branches b ON b.id = ts.branch_id
    LEFT JOIN rooms r ON r.id = ts.room_id AND r.branch_id = ts.branch_id
    WHERE ts.scheduled_date = p_date
      AND ts.status IN ('scheduled', 'attended', 'absent')
      AND (p_branch_id IS NULL OR ts.branch_id = p_branch_id)
  ),

  all_events AS (
    SELECT * FROM class_events
    UNION ALL
    SELECT * FROM makeup_events
    UNION ALL
    SELECT * FROM trial_events
  )
  SELECT jsonb_build_object(
    'events', COALESCE((SELECT jsonb_agg(
      jsonb_build_object(
        'schedule_id', e.schedule_id,
        'class_id', e.class_id,
        'event_type', e.event_type,
        'subject_name', e.subject_name,
        'subject_color', e.subject_color,
        'class_name', e.class_name,
        'class_code', e.class_code,
        'start_time', e.start_time,
        'end_time', e.end_time,
        'enrolled_count', e.enrolled_count,
        'max_students', e.max_students,
        'session_number', e.session_number,
        'total_sessions', e.total_sessions,
        'schedule_status', e.schedule_status,
        'attendance', e.attendance,
        'room_name', e.room_name,
        'room_id', e.room_id,
        'teacher_name', e.teacher_name,
        'teacher_image', e.teacher_image,
        'branch_name', e.branch_name,
        'branch_id', e.branch_id,
        'student_info', e.student_info,
        'extra_info', e.extra_info
      ) ORDER BY e.start_time, e.room_name
    ) FROM all_events e), '[]'::jsonb),
    'rooms', COALESCE((SELECT jsonb_agg(
      jsonb_build_object(
        'room_id', rm.id::text,
        'room_name', rm.name,
        'branch_id', rm.branch_id::text,
        'branch_name', br.name
      ) ORDER BY br.name, rm.name
    ) FROM rooms rm JOIN branches br ON br.id = rm.branch_id
      WHERE rm.is_active = true
        AND (p_branch_id IS NULL OR rm.branch_id = p_branch_id)
    ), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$function$;

-- get_dashboard_stats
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
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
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

-- get_enrollment_stats
CREATE OR REPLACE FUNCTION public.get_enrollment_stats(p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result JSON;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  SELECT json_build_object(
    'total', COUNT(*),
    'active', COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0),
    'completed', COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0),
    'dropped', COALESCE(SUM(CASE WHEN status = 'dropped' THEN 1 ELSE 0 END), 0),
    'totalRevenue', COALESCE(SUM(CASE WHEN status <> 'dropped' AND payment_status = 'paid' THEN paid_amount ELSE 0 END), 0),
    'pendingPayments', COALESCE(
      SUM(CASE WHEN status <> 'dropped' AND payment_status = 'pending' THEN final_price ELSE 0 END) +
      SUM(CASE WHEN status <> 'dropped' AND payment_status = 'partial' THEN (final_price - paid_amount) ELSE 0 END),
      0
    ),
    'pendingAmount', COALESCE(SUM(CASE WHEN status <> 'dropped' AND payment_status = 'pending' THEN final_price ELSE 0 END), 0),
    'partialRemainingAmount', COALESCE(SUM(CASE WHEN status <> 'dropped' AND payment_status = 'partial' THEN (final_price - paid_amount) ELSE 0 END), 0),
    'partialPaidAmount', COALESCE(SUM(CASE WHEN status <> 'dropped' AND payment_status = 'partial' THEN paid_amount ELSE 0 END), 0),
    'pendingCount', COALESCE(SUM(CASE WHEN status <> 'dropped' AND payment_status = 'pending' THEN 1 ELSE 0 END), 0),
    'partialCount', COALESCE(SUM(CASE WHEN status <> 'dropped' AND payment_status = 'partial' THEN 1 ELSE 0 END), 0),
    'paidCount', COALESCE(SUM(CASE WHEN status <> 'dropped' AND payment_status = 'paid' THEN 1 ELSE 0 END), 0)
  ) INTO result
  FROM enrollments
  WHERE (p_branch_id IS NULL OR branch_id = p_branch_id);

  RETURN result;
END;
$function$;

-- get_event_conversion
CREATE OR REPLACE FUNCTION public.get_event_conversion(p_event_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result JSON;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  WITH regs AS (
    SELECT
      er.id AS registration_id,
      er.parent_name,
      er.parent_phone,
      regexp_replace(COALESCE(er.parent_phone, ''), '\D', '', 'g') AS phone_norm,
      er.registered_at
    FROM event_registrations er
    WHERE er.event_id = p_event_id
      AND er.status <> 'cancelled'
      AND NOT er.is_test
      AND er.parent_phone IS NOT NULL
      AND length(regexp_replace(er.parent_phone, '\D', '', 'g')) >= 8
  ),
  -- First qualifying enrollment per registration (within the 7-day window).
  matched AS (
    SELECT
      r.registration_id,
      r.parent_name,
      r.parent_phone,
      r.registered_at,
      e.enrolled_at,
      cl.name AS class_name,
      s.name  AS student_name,
      ROW_NUMBER() OVER (PARTITION BY r.registration_id ORDER BY e.enrolled_at) AS rn
    FROM regs r
    JOIN parents p
      ON regexp_replace(p.phone, '\D', '', 'g') = r.phone_norm
    JOIN enrollments e
      ON e.parent_id = p.id
     AND e.status IN ('active', 'completed')
     AND e.enrolled_at >= r.registered_at
     AND e.enrolled_at <= r.registered_at + INTERVAL '7 days'
    LEFT JOIN classes cl ON cl.id = e.class_id
    LEFT JOIN students s ON s.id = e.student_id
  ),
  converted AS (
    SELECT * FROM matched WHERE rn = 1
  ),
  reg_count AS (SELECT COUNT(*) AS n FROM regs)
  SELECT json_build_object(
    'totalRegistrants', (SELECT n FROM reg_count),
    'converted', (SELECT COUNT(*) FROM converted),
    'conversionRate', CASE WHEN (SELECT n FROM reg_count) > 0
        THEN ROUND(100.0 * (SELECT COUNT(*) FROM converted) / (SELECT n FROM reg_count), 1)
        ELSE 0 END,
    'convertedList', COALESCE((
      SELECT json_agg(json_build_object(
        'registrationId', registration_id,
        'parentName', parent_name,
        'parentPhone', parent_phone,
        'studentName', student_name,
        'className', class_name,
        'registeredAt', registered_at,
        'enrolledAt', enrolled_at
      ) ORDER BY enrolled_at DESC)
      FROM converted
    ), '[]'::json)
  ) INTO result;

  RETURN result;
END;
$function$;

-- get_events_with_stats
CREATE OR REPLACE FUNCTION public.get_events_with_stats(p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result JSON;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  SELECT COALESCE(json_agg(row_to_json(e)), '[]'::json) INTO result
  FROM (
    SELECT
      ev.*,
      COALESCE(reg.total_registrations, 0) AS total_registrations,
      COALESCE(reg.total_attendees, 0) AS total_attendees,
      COALESCE(rbb.registrations_by_branch, '{}'::jsonb) AS registrations_by_branch,
      COALESCE(cap.capacity_by_branch, '{}'::jsonb) AS capacity_by_branch,
      sch.first_event_date,
      sch.last_event_date
    FROM events ev
    LEFT JOIN (
      SELECT
        event_id,
        COUNT(*) AS total_registrations,
        SUM(attendee_count) AS total_attendees
      FROM event_registrations
      WHERE status != 'cancelled' AND NOT is_test
      GROUP BY event_id
    ) reg ON reg.event_id = ev.id
    LEFT JOIN (
      SELECT
        event_id,
        jsonb_object_agg(branch_id::text, branch_attendees) AS registrations_by_branch
      FROM (
        SELECT event_id, branch_id, SUM(attendee_count) AS branch_attendees
        FROM event_registrations
        WHERE status != 'cancelled' AND NOT is_test AND branch_id IS NOT NULL
        GROUP BY event_id, branch_id
      ) r
      GROUP BY event_id
    ) rbb ON rbb.event_id = ev.id
    LEFT JOIN (
      SELECT
        event_id,
        MIN(date) AS first_event_date,
        MAX(date) AS last_event_date
      FROM event_schedules
      WHERE status != 'cancelled'
      GROUP BY event_id
    ) sch ON sch.event_id = ev.id
    LEFT JOIN (
      SELECT
        event_id,
        jsonb_object_agg(bkey, btotal) AS capacity_by_branch
      FROM (
        SELECT
          s.event_id,
          kv.key AS bkey,
          SUM((kv.value)::int) AS btotal
        FROM event_schedules s
        CROSS JOIN LATERAL jsonb_each_text(COALESCE(s.max_attendees_by_branch, '{}'::jsonb)) kv
        WHERE s.status != 'cancelled'
        GROUP BY s.event_id, kv.key
      ) caps
      GROUP BY event_id
    ) cap ON cap.event_id = ev.id
    WHERE (p_branch_id IS NULL OR ev.branch_ids @> ARRAY[p_branch_id])
    ORDER BY ev.created_at DESC
  ) e;

  RETURN result;
END;
$function$;

-- get_reschedule_preview
CREATE OR REPLACE FUNCTION public.get_reschedule_preview()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result json;
BEGIN
  perform public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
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

-- get_teacher_schedule_range
CREATE OR REPLACE FUNCTION public.get_teacher_schedule_range(p_teacher_id uuid, p_from date, p_days integer DEFAULT 7, p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
select public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  select coalesce(jsonb_agg(jsonb_build_object(
    'date', d::date,
    'items', coalesce(public.get_teacher_daily_schedule(p_teacher_id, d::date, p_branch_id), '[]'::jsonb)
  ) order by d), '[]'::jsonb)
  from generate_series(p_from, p_from + (least(greatest(p_days, 1), 14) - 1), interval '1 day') d
$function$;

-- get_upcoming_birthdays
CREATE OR REPLACE FUNCTION public.get_upcoming_birthdays(p_branch_id uuid DEFAULT NULL::uuid, p_days integer DEFAULT 14, p_teacher_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
select public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
with today as (
  select (now() at time zone 'Asia/Bangkok')::date as d
),
st as (
  -- active students with an active enrollment (branch-scoped via the class)
  select distinct s.id, coalesce(nullif(s.nickname, ''), s.name) as display,
         s.name as full_name, s.birthdate
  from public.students s
  join public.enrollments e on e.student_id = s.id and e.status = 'active'
  join public.classes c on c.id = e.class_id and c.status not in ('draft','cancelled')
  where s.is_active = true and s.birthdate is not null
    and (p_branch_id is null or c.branch_id = p_branch_id)
),
bd as (
  -- next occurrence of each student's birthday (>= today)
  select st.*,
    case
      when (st.birthdate + make_interval(years => (date_part('year', t.d) - date_part('year', st.birthdate))::int))::date >= t.d
      then (st.birthdate + make_interval(years => (date_part('year', t.d) - date_part('year', st.birthdate))::int))::date
      else (st.birthdate + make_interval(years => (date_part('year', t.d) - date_part('year', st.birthdate))::int + 1))::date
    end as bday
  from st, today t
),
up as (
  select bd.*, (date_part('year', bd.bday) - date_part('year', bd.birthdate))::int as turning
  from bd, today t
  where bd.bday between t.d and t.d + p_days
),
sess as (
  -- the student's own upcoming sessions within ±2 days of the birthday
  select u.id as student_id,
         jsonb_agg(jsonb_build_object(
           'subjectName', coalesce(su.name, c.name),
           'subjectColor', su.color,
           'sessionDate', cs.session_date,
           'startTime', c.start_time,
           'endTime', c.end_time,
           'branchName', b.name
         ) order by cs.session_date) as sessions
  from up u
  join public.enrollments e on e.student_id = u.id and e.status = 'active'
  join public.classes c on c.id = e.class_id and c.status not in ('draft','cancelled')
  left join public.subjects su on su.id = c.subject_id
  left join public.branches b on b.id = c.branch_id
  join public.class_schedules cs on cs.class_id = c.id and cs.status <> 'cancelled'
  cross join today t
  where (p_branch_id is null or c.branch_id = p_branch_id)
    and cs.session_date between u.bday - 2 and u.bday + 2
    and cs.session_date >= t.d
    -- teacher home: only kids the teacher looks after = classes they own, or
    -- a session they substitute in
    and (p_teacher_id is null or c.teacher_id = p_teacher_id or cs.actual_teacher_id = p_teacher_id)
  group by u.id
)
select coalesce(jsonb_agg(jsonb_build_object(
  'studentName', u.display,
  'fullName', u.full_name,
  'birthday', u.bday,
  'turning', u.turning,
  'sessions', s.sessions
) order by u.bday, u.display), '[]'::jsonb)
from up u
join sess s on s.student_id = u.id;
$function$;


do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'check_availability','check_range_availability','get_admin_users_with_last_login',
      'get_class_lookup_data','get_daily_timetable','get_dashboard_stats','get_enrollment_stats',
      'get_event_conversion','get_events_with_stats','get_reschedule_preview',
      'get_teacher_schedule_range','get_upcoming_birthdays')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
