-- Student photos (owner 9 Dec 2026): children's photos are PRIVATE.
-- students.profile_image stores the storage PATH inside bucket `student-photos`
-- (e.g. students/<id>/<timestamp>.jpg) — never a public URL. Admin UI reads it
-- through signed URLs from /api/admin/students/photo-urls.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-photos', 'student-photos', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- "Needs a photo" = active student, no profile_image, with a not-dropped
-- enrollment in a class that is not finished (status not completed/cancelled
-- and end_date >= today Bangkok). Kids whose classes all ended → no reminder.
--
-- Returns jsonb:
--   today      : rows for students needing a photo who attend on p_date
--                (regular session of their class, or a scheduled makeup that day;
--                 trials excluded — trial kids aren't students yet)
--   total      : count of all students needing a photo (any day) in scope
--   missingIds : those student ids (students list filter "ยังไม่มีรูป")
-- Scope: p_branch_ids null = all branches; p_teacher_id set = only classes /
-- sessions that teacher teaches.
create or replace function public.get_students_needing_photo(
  p_date date,
  p_branch_ids uuid[] default null,
  p_teacher_id uuid default null
) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with today_bkk as (
    select (now() at time zone 'Asia/Bangkok')::date as d
  ),
  needing as (
    select distinct s.id as student_id, c.id as class_id, c.branch_id, c.teacher_id
    from students s
    join enrollments e on e.student_id = s.id and e.status::text not in ('dropped','cancelled')
    join classes c on c.id = e.class_id
    cross join today_bkk t
    where coalesce(s.is_active, true)
      and coalesce(s.profile_image, '') = ''
      and c.status::text not in ('completed','cancelled')
      and c.end_date >= t.d
  ),
  scoped as (
    select * from needing n
    where (p_branch_ids is null or n.branch_id = any(p_branch_ids))
      and (p_teacher_id is null or n.teacher_id = p_teacher_id)
  ),
  regular as (
    select n.student_id, 'class'::text as kind, sub.name as subject_name, c.name as class_name,
           coalesce(cs.actual_start_time, c.start_time) as start_time,
           coalesce(cs.actual_end_time, c.end_time) as end_time,
           c.branch_id
    from needing n
    join classes c on c.id = n.class_id
    join class_schedules cs on cs.class_id = c.id and cs.session_date = p_date and cs.status::text <> 'cancelled'
    left join subjects sub on sub.id = c.subject_id
    where (p_branch_ids is null or c.branch_id = any(p_branch_ids))
      and (p_teacher_id is null or coalesce(cs.actual_teacher_id, c.teacher_id) = p_teacher_id)
      -- on leave for this session (makeup pending/scheduled) → not coming
      and not exists (
        select 1 from makeup_classes m
        where m.original_schedule_id = cs.id and m.student_id = n.student_id
          and m.status::text in ('pending','scheduled')
      )
  ),
  makeups as (
    select m.student_id, 'makeup'::text as kind,
           coalesce(sub.name, m.subject_name) as subject_name, m.class_name,
           m.makeup_start_time as start_time, m.makeup_end_time as end_time,
           coalesce(m.makeup_branch_id, m.branch_id) as branch_id
    from makeup_classes m
    left join subjects sub on sub.id = m.subject_id
    where m.makeup_date = p_date and m.status::text = 'scheduled'
      and m.student_id in (select student_id from needing)
      and (p_branch_ids is null or coalesce(m.makeup_branch_id, m.branch_id) = any(p_branch_ids))
      and (p_teacher_id is null or m.makeup_teacher_id = p_teacher_id)
  ),
  today_rows as (
    select distinct r.* from (select * from regular union all select * from makeups) r
  )
  select jsonb_build_object(
    'today', coalesce((
      select jsonb_agg(jsonb_build_object(
        'studentId', s.id, 'name', s.name, 'nickname', s.nickname,
        'kind', r.kind, 'subjectName', r.subject_name, 'className', r.class_name,
        'startTime', to_char(r.start_time, 'HH24:MI'), 'endTime', to_char(r.end_time, 'HH24:MI'),
        'branchId', r.branch_id
      ) order by r.start_time, s.nickname)
      from today_rows r join students s on s.id = r.student_id
    ), '[]'::jsonb),
    'total', (select count(distinct student_id) from scoped),
    'missingIds', coalesce((select jsonb_agg(distinct student_id) from scoped), '[]'::jsonb)
  );
$$;

revoke all on function public.get_students_needing_photo(date, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.get_students_needing_photo(date, uuid[], uuid) to service_role;
