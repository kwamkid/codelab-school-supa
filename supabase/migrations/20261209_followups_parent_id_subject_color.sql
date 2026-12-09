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
  'parentId', (select p.id from parents p where t.ph <> '' and regexp_replace(p.phone, '\D', '', 'g') = t.ph order by p.created_at limit 1),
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

CREATE OR REPLACE FUNCTION public.get_at_risk_students(p_branch_ids uuid[] DEFAULT NULL::uuid[], p_min_streak integer DEFAULT 2)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with today as (select (now() at time zone 'Asia/Bangkok')::date as d),
hist as (
  select e.id as enrollment_id, e.student_id, e.parent_id, e.branch_id, e.class_id,
         cs.session_date, a.status::text as st,
         row_number() over (partition by e.id order by cs.session_date desc) as rn
  from enrollments e
  join classes c on c.id = e.class_id and c.status = 'started'
  join class_schedules cs on cs.class_id = c.id and cs.status <> 'cancelled'
  join attendance a on a.schedule_id = cs.id and a.student_id = e.student_id, today
  where e.status = 'active'
    and cs.session_date <= today.d
    and (p_branch_ids is null or e.branch_id = any (p_branch_ids))
),
streaks as (
  select enrollment_id, student_id, parent_id, branch_id, class_id,
         coalesce(min(rn) filter (where st in ('present', 'late')) - 1, count(*)) as streak,
         max(session_date) filter (where st in ('present', 'late')) as last_present,
         max(session_date) as last_checked
  from hist group by 1, 2, 3, 4, 5
),
risk as (
  select s.*,
         (select min(h.session_date) from hist h where h.enrollment_id = s.enrollment_id and h.rn <= s.streak) as streak_start,
         (select count(*) from hist h where h.enrollment_id = s.enrollment_id and h.rn <= s.streak and h.st = 'absent') as absent_n,
         (select count(*) from hist h where h.enrollment_id = s.enrollment_id and h.rn <= s.streak and h.st <> 'absent') as excused_n
  from streaks s
  where s.streak >= greatest(coalesce(p_min_streak, 2), 1)
)
select coalesce(jsonb_agg(jsonb_build_object(
  'enrollmentId', r.enrollment_id,
  'studentId', r.student_id,
  'branchId', r.branch_id,
  'branchName', b.name,
  'studentName', st.name,
  'studentNickname', st.nickname,
  'parentName', coalesce(nullif(pa.display_name, ''), pa.line_display_name),
  'parentPhone', pa.phone,
  'parentId', pa.id,
  'studentImage', st.profile_image,
  'classId', r.class_id,
  'classCode', c.name,
  'subject', trim(su.name), 'subjectColor', su.color,
  'teacher', coalesce(t.nickname, t.name),
  'streak', r.streak,
  'absent', r.absent_n,
  'excused', r.excused_n,
  'lastPresent', to_char(r.last_present, 'YYYY-MM-DD'),
  'lastChecked', to_char(r.last_checked, 'YYYY-MM-DD'),
  'episode', to_char(r.streak_start, 'YYYY-MM-DD')
) || public.followup_json('at_risk', r.enrollment_id, to_char(r.streak_start, 'YYYY-MM-DD'))
order by r.streak desc, r.last_checked desc), '[]'::jsonb)
from risk r
join students st on st.id = r.student_id
left join parents pa on pa.id = r.parent_id
join classes c on c.id = r.class_id
left join subjects su on su.id = c.subject_id
left join teachers t on t.id = c.teacher_id
join branches b on b.id = r.branch_id;
$function$;

CREATE OR REPLACE FUNCTION public.get_ending_students(p_branch_ids uuid[] DEFAULT NULL::uuid[], p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with today as (select (now() at time zone 'Asia/Bangkok')::date as d),
e as (
  select en.id as enrollment_id, en.student_id, en.parent_id, en.branch_id, c.id as class_id,
         c.name as class_code, c.start_date, c.end_date, c.subject_id, c.teacher_id
  from enrollments en
  join classes c on c.id = en.class_id and c.status = 'started', today
  where en.status = 'active'
    and c.end_date between today.d and today.d + coalesce(p_days, 30)
    and (p_branch_ids is null or en.branch_id = any (p_branch_ids))
),
x as (
  select e.*,
         (select count(*) from class_schedules cs, today
          where cs.class_id = e.class_id and cs.status <> 'cancelled' and cs.session_date >= today.d) as sessions_left,
         (select jsonb_build_object('subject', trim(s2.name), 'startDate', to_char(c2.start_date, 'YYYY-MM-DD'))
          from enrollments en2
          join classes c2 on c2.id = en2.class_id
          left join subjects s2 on s2.id = c2.subject_id
          where en2.student_id = e.student_id and en2.status <> 'dropped' and c2.id <> e.class_id
            and c2.status not in ('completed', 'cancelled') and c2.start_date >= e.start_date
          order by c2.start_date limit 1) as renewed_to
  from e
)
select coalesce(jsonb_agg(jsonb_build_object(
  'enrollmentId', x.enrollment_id,
  'studentId', x.student_id,
  'branchId', x.branch_id,
  'branchName', b.name,
  'studentName', st.name,
  'studentNickname', st.nickname,
  'parentName', coalesce(nullif(pa.display_name, ''), pa.line_display_name),
  'parentPhone', pa.phone,
  'parentId', pa.id,
  'studentImage', st.profile_image,
  'classId', x.class_id,
  'classCode', x.class_code,
  'subject', trim(su.name), 'subjectColor', su.color,
  'teacher', coalesce(t.nickname, t.name),
  'endDate', to_char(x.end_date, 'YYYY-MM-DD'),
  'daysLeft', x.end_date - (select d from today),
  'sessionsLeft', x.sessions_left,
  'renewedTo', x.renewed_to,
  'episode', to_char(x.end_date, 'YYYY-MM-DD')
) || public.followup_json('ending', x.enrollment_id, to_char(x.end_date, 'YYYY-MM-DD'))
order by x.end_date, st.nickname), '[]'::jsonb)
from x
join students st on st.id = x.student_id
left join parents pa on pa.id = x.parent_id
left join subjects su on su.id = x.subject_id
left join teachers t on t.id = x.teacher_id
join branches b on b.id = x.branch_id;
$function$;

