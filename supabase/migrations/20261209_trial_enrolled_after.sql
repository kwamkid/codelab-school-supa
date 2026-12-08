-- get_trial_enrolled_after(p_branch_ids): for bookings still at 'completed'
-- (เรียนแล้ว), the courses the family enrolled in on/after the last attended
-- trial day — same family rule as get_trial_followups (parent phone digits =
-- parents.phone). The trial list shows them so an admin can confirm the move
-- to 'converted' (ลงทะเบียนแล้ว); nothing is changed automatically.
-- Family-level: siblings' courses show too (names in the payload tell them apart).
create or replace function public.get_trial_enrolled_after(p_branch_ids uuid[] default null)
returns table (booking_id uuid, courses jsonb)
language sql stable security definer set search_path = public
as $$
  with b as (
    select tb.id,
           regexp_replace(coalesce(tb.parent_phone, ''), '\D', '', 'g') as ph,
           (select max(ts.scheduled_date) from trial_sessions ts
             where ts.booking_id = tb.id and ts.attended) as last_trial
      from trial_bookings tb
     where tb.status = 'completed'
       and (p_branch_ids is null or tb.branch_id = any(p_branch_ids))
  ), m as (
    select distinct on (b.id, e.id)
           b.id as booking_id, e.id as enrollment_id,
           coalesce(nullif(btrim(s.nickname), ''), s.name) as student,
           sub.name as subject, sub.color as subject_color,
           c.start_date, e.enrolled_at
      from b
      join parents p on regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') = b.ph
      join students s on s.parent_id = p.id
      join enrollments e on e.student_id = s.id and e.status <> 'dropped'
      join classes c on c.id = e.class_id
      join subjects sub on sub.id = c.subject_id
     where b.ph <> '' and b.last_trial is not null
       and (c.start_date >= b.last_trial or e.enrolled_at::date >= b.last_trial)
  )
  select m.booking_id,
         jsonb_agg(jsonb_build_object(
           'student', m.student, 'subject', m.subject, 'subjectColor', m.subject_color,
           'startDate', m.start_date, 'enrolledAt', m.enrolled_at::date
         ) order by m.start_date, m.subject)
    from m
   group by m.booking_id
$$;

revoke all on function public.get_trial_enrolled_after(uuid[]) from public, anon, authenticated;
grant execute on function public.get_trial_enrolled_after(uuid[]) to service_role;
