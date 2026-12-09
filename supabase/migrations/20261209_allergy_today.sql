-- Allergy alert for the day (owner 9 Dec 2026): students with a real allergy who attend
-- on p_date — dashboard card (admins, branch scope) + /teacher (only that teacher's sessions).
--
-- allergy_text() = the SQL twin of lib/allergy.ts allergyText(): free text that only says
-- "none" (ไม่มี, -, No, ไม่แพ้…) is NOT an allergy. Keep the two patterns identical.

create or replace function public.allergy_text(p text)
returns text
language sql
immutable
as $$
  select case
    when nullif(btrim(p), '') is null then null
    when btrim(p) ~* '^(-+|ไม่มี.*|ไม่แพ้.*|no|none|nil|n/?a|null)$' then null
    else btrim(p)
  end
$$;

-- Same "who attends today" rule as get_students_needing_photo: regular session of an
-- active/not-dropped enrollment (minus kids on leave for it) + scheduled makeups.
create or replace function public.get_allergy_students_on(
  p_date date,
  p_branch_ids uuid[] default null,
  p_teacher_id uuid default null
) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with allergic as (
    select s.id, s.name, s.nickname, public.allergy_text(s.allergies) as allergy, nullif(btrim(s.special_needs), '') as special
    from students s
    where coalesce(s.is_active, true) and public.allergy_text(s.allergies) is not null
  ),
  regular as (
    select a.id as student_id, 'class'::text as kind, coalesce(sub.name, c.name) as subject_name,
           coalesce(cs.actual_start_time, c.start_time) as start_time,
           coalesce(cs.actual_end_time, c.end_time) as end_time,
           c.branch_id
    from allergic a
    join enrollments e on e.student_id = a.id and e.status::text not in ('dropped','cancelled','transferred','completed')
    join classes c on c.id = e.class_id and c.status::text not in ('completed','cancelled','draft')
    join class_schedules cs on cs.class_id = c.id and cs.session_date = p_date and cs.status::text <> 'cancelled'
    left join subjects sub on sub.id = c.subject_id
    where (p_branch_ids is null or c.branch_id = any(p_branch_ids))
      and (p_teacher_id is null or coalesce(cs.actual_teacher_id, c.teacher_id) = p_teacher_id)
      and not exists (
        select 1 from makeup_classes m
        where m.original_schedule_id = cs.id and m.student_id = a.id
          and m.status::text in ('pending','scheduled')
      )
  ),
  makeups as (
    select a.id as student_id, 'makeup'::text as kind, coalesce(sub.name, m.subject_name) as subject_name,
           m.makeup_start_time as start_time, m.makeup_end_time as end_time,
           coalesce(m.makeup_branch_id, m.branch_id) as branch_id
    from allergic a
    join makeup_classes m on m.student_id = a.id and m.makeup_date = p_date and m.status::text = 'scheduled'
    left join subjects sub on sub.id = m.subject_id
    where (p_branch_ids is null or coalesce(m.makeup_branch_id, m.branch_id) = any(p_branch_ids))
      and (p_teacher_id is null or m.makeup_teacher_id = p_teacher_id)
  ),
  rows_ as (
    select distinct r.* from (select * from regular union all select * from makeups) r
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'studentId', a.id, 'name', a.name, 'nickname', a.nickname,
    'allergy', a.allergy, 'specialNeeds', a.special,
    'kind', r.kind, 'subjectName', r.subject_name,
    'startTime', to_char(r.start_time, 'HH24:MI'), 'endTime', to_char(r.end_time, 'HH24:MI'),
    'branchId', r.branch_id
  ) order by r.start_time, a.nickname), '[]'::jsonb)
  from rows_ r join allergic a on a.id = r.student_id;
$$;

revoke all on function public.get_allergy_students_on(date, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.get_allergy_students_on(date, uuid[], uuid) to service_role;
