-- get_trial_followups: also return subjectColor so the list can show the shared SubjectBadge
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
$function$

;
