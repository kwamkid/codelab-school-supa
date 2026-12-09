-- Admin test mode for the event registration + online trial booking forms (owner 2026-12-10,
-- pattern lib/server/form-test.ts). Staff fill the real parent form from the admin app; those rows are
-- flagged is_test: they never take an event seat, never notify, and every count/report below skips them.
-- Function bodies = live definitions (pg_get_functiondef 2026-12-10) + only the "not is_test" filters.

alter table public.event_registrations add column if not exists is_test boolean not null default false;
create index if not exists event_registrations_test_idx on public.event_registrations (event_id) where is_test;

alter table public.trial_bookings add column if not exists is_test boolean not null default false;
create index if not exists trial_bookings_test_idx on public.trial_bookings (created_at) where is_test;

CREATE OR REPLACE FUNCTION public.get_business_dashboard(p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with bounds as (
  select
    date_trunc('month', coalesce(p_from, (now() at time zone 'Asia/Bangkok')::date - interval '11 months'))::date as m_from,
    date_trunc('month', coalesce(p_to, (now() at time zone 'Asia/Bangkok')::date))::date as m_to,
    (now() at time zone 'Asia/Bangkok')::date as today
),
months as (
  select generate_series(b.m_from, b.m_to, interval '1 month')::date as m from bounds b
),
br as (
  select id, name from branches
),
grid as (
  select months.m, br.id as branch_id from months cross join br
),
enr as (
  select e.id, e.parent_id, e.branch_id, e.class_id, e.final_price, e.paid_amount, e.status, e.payment_status,
         (e.enrolled_at at time zone 'Asia/Bangkok')::date as d,
         date_trunc('month', e.enrolled_at at time zone 'Asia/Bangkok')::date as m
  from enrollments e
  where e.status <> 'dropped'
),
first_fam as (
  select parent_id, min(m) as first_m from enr group by parent_id
),
sales as (
  select e.m, e.branch_id,
         count(*) as enrollments,
         sum(e.final_price) as sales,
         sum(least(e.paid_amount, e.final_price)) as collected,
         sum(greatest(e.final_price - e.paid_amount, 0)) filter (where e.payment_status <> 'paid') as unpaid,
         sum(greatest(e.final_price - e.paid_amount, 0)) filter (where e.payment_status = 'paid') as unrecorded,
         count(*) filter (where e.payment_status = 'paid' and e.final_price > e.paid_amount) as unrecorded_count,
         count(distinct e.parent_id) filter (where f.first_m = e.m) as new_families,
         count(distinct e.parent_id) filter (where f.first_m < e.m) as returning_families
  from enr e join first_fam f using (parent_id)
  group by 1, 2
),
families_all as (
  select e.m,
         count(distinct e.parent_id) filter (where f.first_m = e.m) as new_families,
         count(distinct e.parent_id) filter (where f.first_m < e.m) as returning_families
  from enr e join first_fam f using (parent_id), bounds b
  where e.m between b.m_from and b.m_to
  group by 1
),
families_range as (
  select count(distinct e.parent_id) filter (where f.first_m between b.m_from and b.m_to) as new_families
  from enr e join first_fam f using (parent_id), bounds b
  where e.m between b.m_from and b.m_to
),
cash as (
  select date_trunc('month', p.transaction_date at time zone 'Asia/Bangkok')::date as m,
         e.branch_id, sum(p.amount) as cash
  from payment_transactions p join enrollments e on e.id = p.enrollment_id
  group by 1, 2
),
bookings as (
  select date_trunc('month', tb.created_at at time zone 'Asia/Bangkok')::date as m,
         tb.branch_id, count(*) as trial_bookings
  from trial_bookings tb
  where not tb.is_test
  group by 1, 2
),
fam_phone as (
  select regexp_replace(p.phone, '\D', '', 'g') as ph, e.d
  from enr e join parents p on p.id = e.parent_id
  where coalesce(p.phone, '') <> ''
),
trials as (
  select date_trunc('month', ts.scheduled_date)::date as m, ts.branch_id,
         count(*) filter (where ts.status = 'attended') as trial_attended,
         count(*) filter (where ts.status = 'absent') as trial_no_show,
         count(*) filter (
           where ts.status = 'attended' and (
             coalesce(ts.converted, false)
             or exists (
               select 1 from fam_phone fp
               where fp.ph = regexp_replace(tb.parent_phone, '\D', '', 'g')
                 and fp.d >= ts.scheduled_date
             )
           )
         ) as trial_converted
  from trial_sessions ts join trial_bookings tb on tb.id = ts.booking_id and not tb.is_test
  group by 1, 2
),
sched as (
  select cs.id, cs.session_date, c.branch_id,
         coalesce(cs.actual_teacher_id, c.teacher_id) as teacher_id,
         date_trunc('month', cs.session_date)::date as m
  from class_schedules cs join classes c on c.id = cs.class_id, bounds b
  where cs.status <> 'cancelled'
    and cs.session_date >= b.m_from
    and cs.session_date <= least(b.today, (b.m_to + interval '1 month - 1 day')::date)
),
checks as (
  select s.m, s.branch_id,
         count(*) as sessions,
         count(*) filter (where exists (select 1 from attendance a where a.schedule_id = s.id
           and not public.attendance_is_auto(a.note, a.checked_by))) as checked
  from sched s group by 1, 2
),
att as (
  select s.m, s.branch_id, s.teacher_id,
         count(*) as attended,
         count(*) filter (where coalesce(trim(a.feedback), '') <> '') as feedback,
         count(*) filter (where cardinality(a.photos) > 0) as photos
  from attendance a join sched s on s.id = a.schedule_id
  where a.status in ('present', 'late')
  group by 1, 2, 3
),
att_br as (
  select m, branch_id, sum(attended) as attended, sum(feedback) as feedback
  from att group by 1, 2
),
monthly as (
  select g.m, g.branch_id,
         coalesce(s.enrollments, 0) as enrollments,
         coalesce(s.sales, 0) as sales,
         coalesce(c.cash, 0) as cash,
         coalesce(s.collected, 0) as collected,
         coalesce(s.unpaid, 0) as unpaid,
         coalesce(s.unrecorded, 0) as unrecorded,
         coalesce(s.unrecorded_count, 0) as unrecorded_count,
         coalesce(s.new_families, 0) as new_families,
         coalesce(s.returning_families, 0) as returning_families,
         coalesce(bk.trial_bookings, 0) as trial_bookings,
         coalesce(t.trial_attended, 0) as trial_attended,
         coalesce(t.trial_converted, 0) as trial_converted,
         coalesce(t.trial_no_show, 0) as trial_no_show,
         coalesce(ch.sessions, 0) as sessions,
         coalesce(ch.checked, 0) as checked,
         coalesce(ab.attended, 0) as attended,
         coalesce(ab.feedback, 0) as feedback
  from grid g
  left join sales s on s.m = g.m and s.branch_id = g.branch_id
  left join cash c on c.m = g.m and c.branch_id = g.branch_id
  left join bookings bk on bk.m = g.m and bk.branch_id = g.branch_id
  left join trials t on t.m = g.m and t.branch_id = g.branch_id
  left join checks ch on ch.m = g.m and ch.branch_id = g.branch_id
  left join att_br ab on ab.m = g.m and ab.branch_id = g.branch_id
),
courses as (
  select e.branch_id, trim(s.name) as subject, count(*) as enrollments, sum(e.final_price) as sales
  from enr e
  join classes c on c.id = e.class_id
  join subjects s on s.id = c.subject_id, bounds b
  where e.m between b.m_from and b.m_to
  group by 1, 2
),
-- ---------- classes ----------
-- students per class = real non-dropped enrollments (classes.enrolled_count can drift)
class_students as (
  select class_id, count(*) as students, sum(final_price) as revenue,
         sum(least(paid_amount, final_price)) as collected
  from enrollments where status <> 'dropped' group by 1
),
cls as (
  select c.id, c.name, c.branch_id, c.status, c.start_date, c.end_date, c.start_time, c.end_time,
         c.days_of_week, c.max_students, c.min_students, c.teacher_id,
         coalesce(cs.students, 0) as students, coalesce(cs.revenue, 0) as revenue,
         coalesce(cs.collected, 0) as collected, trim(su.name) as subject,
         coalesce(t.nickname, t.name) as teacher
  from classes c
  left join class_students cs on cs.class_id = c.id
  left join subjects su on su.id = c.subject_id
  left join teachers t on t.id = c.teacher_id
  where c.status <> 'cancelled'
),
-- classes opened per month (by start_date) — for growth vs previous month / last year
classes_monthly as (
  select date_trunc('month', c.start_date)::date as m, c.branch_id,
         count(*) as opened, sum(c.students) as students, sum(coalesce(c.max_students, 0)) as seats,
         sum(c.revenue) as revenue
  from cls c, bounds b
  where c.start_date >= (b.m_from - interval '12 months') and c.start_date < (b.m_to + interval '1 month')
  group by 1, 2
),
-- continuation: students whose class ended in month M → enrolled in another class
-- starting within [end-30d, end+60d]. Recent months keep rising as people re-enroll.
finished as (
  select e.student_id, e.branch_id, c.id as class_id, c.end_date,
         date_trunc('month', c.end_date)::date as m
  from enrollments e join cls c on c.id = e.class_id, bounds b
  where e.status <> 'dropped' and c.end_date between b.m_from and least(b.today, (b.m_to + interval '1 month - 1 day')::date)
),
continuation as (
  select f.m, f.branch_id, count(*) as finished,
         count(*) filter (where exists (
           select 1 from enrollments e2 join cls c2 on c2.id = e2.class_id
           where e2.student_id = f.student_id and e2.status <> 'dropped' and c2.id <> f.class_id
             and c2.start_date between f.end_date - 30 and f.end_date + 60
         )) as continued
  from finished f group by 1, 2
),
class_row as (
  select c.*, jsonb_build_object(
    'id', c.id, 'code', c.name, 'subject', c.subject, 'branchId', c.branch_id, 'status', c.status,
    'startDate', to_char(c.start_date, 'YYYY-MM-DD'), 'endDate', to_char(c.end_date, 'YYYY-MM-DD'),
    'startTime', to_char(c.start_time, 'HH24:MI'), 'endTime', to_char(c.end_time, 'HH24:MI'),
    'daysOfWeek', c.days_of_week, 'teacher', c.teacher,
    'students', c.students, 'maxStudents', c.max_students, 'minStudents', c.min_students
  ) as j
  from cls c
),
-- at-risk: active enrollment in a running class whose most recent CHECKED sessions
-- are consecutive non-attendance (absent/leave/sick). streak = sessions since last
-- present/late (all checked sessions if never present). Unchecked sessions are skipped.
att_hist as (
  select e.id as enrollment_id, e.student_id, e.parent_id, e.branch_id, e.class_id,
         cs.session_date, a.status::text as st,
         row_number() over (partition by e.id order by cs.session_date desc) as rn
  from enrollments e
  join cls c on c.id = e.class_id and c.status = 'started'
  join class_schedules cs on cs.class_id = c.id and cs.status <> 'cancelled'
  join attendance a on a.schedule_id = cs.id and a.student_id = e.student_id, bounds b
  where e.status = 'active' and cs.session_date <= b.today
),
streaks as (
  select enrollment_id, student_id, parent_id, branch_id, class_id,
         coalesce(min(rn) filter (where st in ('present', 'late')) - 1, count(*)) as streak,
         max(session_date) filter (where st in ('present', 'late')) as last_present,
         max(session_date) as last_checked
  from att_hist group by 1, 2, 3, 4, 5
),
at_risk as (
  select s.*, 
         (select count(*) from att_hist h where h.enrollment_id = s.enrollment_id and h.rn <= s.streak and h.st = 'absent') as absent_n,
         (select count(*) from att_hist h where h.enrollment_id = s.enrollment_id and h.rn <= s.streak and h.st <> 'absent') as excused_n
  from streaks s where s.streak >= 2
),
-- forward revenue: enrollments in classes that haven't started yet
forward as (
  select c.branch_id, count(distinct c.id) as classes, sum(c.students) as enrollments,
         sum(c.revenue) as sales, sum(c.collected) as collected
  from cls c, bounds b
  where c.start_date > b.today and c.status not in ('completed', 'started')
  group by 1
)
select jsonb_build_object(
  'generatedAt', now(),
  'from', to_char((select m_from from bounds), 'YYYY-MM'),
  'to', to_char((select m_to from bounds), 'YYYY-MM'),
  'today', to_char((select today from bounds), 'YYYY-MM-DD'),
  'branches', coalesce((
    select jsonb_agg(jsonb_build_object('id', br.id, 'name', br.name) order by br.name)
    from br
  ), '[]'::jsonb),
  'monthly', coalesce((
    select jsonb_agg(jsonb_build_object(
      'month', to_char(m, 'YYYY-MM'), 'branchId', branch_id,
      'enrollments', enrollments, 'sales', sales, 'cash', cash,
      'collected', collected, 'unpaid', unpaid, 'unrecorded', unrecorded, 'unrecordedCount', unrecorded_count,
      'newFamilies', new_families, 'returningFamilies', returning_families,
      'trialBookings', trial_bookings, 'trialAttended', trial_attended,
      'trialConverted', trial_converted, 'trialNoShow', trial_no_show,
      'sessions', sessions, 'checked', checked,
      'attended', attended, 'feedback', feedback
    ) order by m, branch_id)
    from monthly
  ), '[]'::jsonb),
  'familiesAll', coalesce((
    select jsonb_agg(jsonb_build_object(
      'month', to_char(months.m, 'YYYY-MM'),
      'newFamilies', coalesce(fa.new_families, 0),
      'returningFamilies', coalesce(fa.returning_families, 0)
    ) order by months.m)
    from months left join families_all fa on fa.m = months.m
  ), '[]'::jsonb),
  'newFamiliesInRange', (select new_families from families_range),
  'classesMonthly', coalesce((
    select jsonb_agg(jsonb_build_object(
      'month', to_char(m, 'YYYY-MM'), 'branchId', branch_id,
      'opened', opened, 'students', students, 'seats', seats, 'revenue', revenue
    ) order by m, branch_id) from classes_monthly
  ), '[]'::jsonb),
  'continuation', coalesce((
    select jsonb_agg(jsonb_build_object(
      'month', to_char(m, 'YYYY-MM'), 'branchId', branch_id, 'finished', finished, 'continued', continued
    ) order by m, branch_id) from continuation
  ), '[]'::jsonb),
  -- snapshot as of today (ignores the selected range)
  'classesActive', coalesce((
    select jsonb_agg(jsonb_build_object('branchId', branch_id, 'classes', n, 'students', st, 'seats', seats))
    from (
      select c.branch_id, count(*) as n, sum(c.students) as st, sum(coalesce(c.max_students, 0)) as seats
      from cls c, bounds b
      where c.status = 'started' or (c.status <> 'completed' and c.start_date <= b.today and c.end_date >= b.today)
      group by 1
    ) x
  ), '[]'::jsonb),
  'classesUpcoming', coalesce((
    select jsonb_agg(cr.j order by cr.start_date, cr.start_time)
    from class_row cr, bounds b
    where cr.status not in ('completed', 'started') and cr.start_date > b.today and cr.start_date <= b.today + 60
  ), '[]'::jsonb),
  'classesEndingThisMonth', coalesce((
    select jsonb_agg(cr.j order by cr.end_date)
    from class_row cr, bounds b
    where cr.end_date between date_trunc('month', b.today)::date and (date_trunc('month', b.today) + interval '1 month - 1 day')::date
  ), '[]'::jsonb),
  'atRiskStudents', coalesce((
    select jsonb_agg(jsonb_build_object(
      'enrollmentId', r.enrollment_id, 'studentId', r.student_id, 'branchId', r.branch_id,
      'studentName', st.name, 'studentNickname', st.nickname,
      'parentName', coalesce(nullif(pa.display_name, ''), pa.line_display_name), 'parentPhone', pa.phone,
      'classId', r.class_id, 'subject', c.subject, 'teacher', c.teacher,
      'streak', r.streak, 'absent', r.absent_n, 'excused', r.excused_n,
      'lastPresent', to_char(r.last_present, 'YYYY-MM-DD'), 'lastChecked', to_char(r.last_checked, 'YYYY-MM-DD')
    ) order by r.streak desc, r.last_checked desc)
    from at_risk r
    join students st on st.id = r.student_id
    left join parents pa on pa.id = r.parent_id
    join cls c on c.id = r.class_id
  ), '[]'::jsonb),
  'forwardRevenue', coalesce((
    select jsonb_agg(jsonb_build_object(
      'branchId', branch_id, 'classes', classes, 'enrollments', enrollments, 'sales', sales, 'collected', collected
    )) from forward
  ), '[]'::jsonb),
  'courses', coalesce((
    select jsonb_agg(jsonb_build_object(
      'branchId', branch_id, 'subject', subject, 'enrollments', enrollments, 'sales', sales
    ) order by sales desc)
    from courses
  ), '[]'::jsonb),
  'teachers', coalesce((
    select jsonb_agg(jsonb_build_object(
      'month', to_char(a.m, 'YYYY-MM'), 'branchId', a.branch_id,
      'teacherId', a.teacher_id, 'nickname', coalesce(t.nickname, t.name, '-'), 'isActive', coalesce(t.is_active, true),
      'attended', a.attended, 'feedback', a.feedback, 'photos', a.photos
    ) order by a.m, t.nickname)
    from att a left join teachers t on t.id = a.teacher_id
  ), '[]'::jsonb)
);
$function$;

CREATE OR REPLACE FUNCTION public.chat_funnel_rows(p_conversation_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(conversation_id uuid, stage text, stage_at timestamp with time zone, manual text, manual_by_name text, interest_subject_ids uuid[], chat_started_at timestamp with time zone, ad_campaign text, ad_name text, ad_title text, ad_photo text, ad_first_at timestamp with time zone, ad_count integer, enrolled_after_chat boolean, paid_after_chat boolean, revenue_after_chat numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with today as (select (now() at time zone 'Asia/Bangkok')::date as d),
conv as (
  select v.id, v.created_at, v.trial_booking_id, v.enrollment_id,
         v.funnel_manual, v.funnel_manual_at, v.funnel_manual_by_name, v.funnel_interest_subject_ids,
         c.id as contact_id, c.parent_id, c.platform_user_id, ch.type as channel_type,
         nullif(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), '') as contact_phone
    from chat_conversations v
    join chat_contacts c on c.id = v.contact_id
    join chat_channels ch on ch.id = v.channel_id
   where p_conversation_ids is null or v.id = any(p_conversation_ids)
),
fam_parent as (
  select conv.id as conv_id, conv.parent_id from conv where conv.parent_id is not null
  union
  select conv.id, p.id from conv join parents p
    on conv.channel_type = 'line' and p.line_user_id = conv.platform_user_id
  union
  select conv.id, r.parent_id from conv join parent_line_recipients r
    on conv.channel_type = 'line' and r.line_user_id = conv.platform_user_id
   and r.is_active and r.accepted_at is not null
),
fam_phone as (
  select fp.conv_id, nullif(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), '') as phone
    from fam_parent fp join parents p on p.id = fp.parent_id
  union
  select conv.id, conv.contact_phone from conv
),
bookings as (
  select conv.id as conv_id, tb.id as booking_id, tb.created_at
    from conv join trial_bookings tb on tb.id = conv.trial_booking_id and tb.status <> 'cancelled' and not tb.is_test
  union
  select fp.conv_id, tb.id, tb.created_at
    from fam_phone fp
    join trial_bookings tb
      on fp.phone is not null and length(fp.phone) >= 9
     and regexp_replace(coalesce(tb.parent_phone, ''), '\D', '', 'g') = fp.phone
     and tb.status <> 'cancelled'
     and not tb.is_test
),
sess as (
  select b.conv_id,
         max(b.created_at) as booked_at,
         bool_or(s.status = 'attended' or coalesce(s.attended, false)) as attended,
         max(case when s.status = 'attended' or coalesce(s.attended, false) then s.scheduled_date end) as attended_date,
         bool_or(s.status = 'scheduled' and s.scheduled_date >= (select d from today)) as upcoming,
         bool_or(s.status = 'absent') as absent,
         max(case when s.status = 'absent' then s.scheduled_date end) as absent_date
    from bookings b
    left join trial_sessions s on s.booking_id = b.booking_id and s.status <> 'cancelled'
   group by b.conv_id
),
enr as (
  select distinct x.conv_id, e.id, e.enrolled_at, e.final_price, e.paid_amount, e.payment_status::text as payment_status,
         e.status::text as status, cl.start_date, cl.end_date
    from (
      select conv.id as conv_id, conv.enrollment_id as eid from conv where conv.enrollment_id is not null
      union
      select fp.conv_id, e.id from fam_parent fp join enrollments e on e.parent_id = fp.parent_id
    ) x
    join enrollments e on e.id = x.eid and e.status::text <> 'dropped'
    join classes cl on cl.id = e.class_id
),
enr_agg as (
  select e.conv_id,
         max(e.enrolled_at) as last_enrolled_at,
         bool_or(e.payment_status = 'paid' or (coalesce(e.final_price, 0) > 0 and coalesce(e.paid_amount, 0) >= e.final_price)) as any_paid,
         -- an active course ending within 30 days with nothing booked after it
         bool_or(
           e.status = 'active'
           and e.end_date between (select d from today) and (select d from today) + 30
           and not exists (
             select 1 from enr n where n.conv_id = e.conv_id and n.id <> e.id
               and n.start_date > e.start_date and n.start_date >= e.end_date - 30)
         ) as ending_open,
         max(e.end_date) filter (where e.status = 'active') as ending_date
    from enr e
   group by e.conv_id
),
renew as (
  select a.conv_id, max(b.enrolled_at) as renewed_at
    from enr a join enr b on a.conv_id = b.conv_id and a.id <> b.id
   where b.start_date > a.start_date and b.start_date >= a.end_date - 30
   group by a.conv_id
),
after_chat as (
  select e.conv_id,
         bool_or(true) as enrolled,
         bool_or(e.payment_status = 'paid' or (coalesce(e.final_price, 0) > 0 and coalesce(e.paid_amount, 0) >= e.final_price)) as paid,
         sum(coalesce(e.final_price, 0)) as revenue
    from enr e join conv on conv.id = e.conv_id
   where e.enrolled_at >= conv.created_at - interval '1 day'
   group by e.conv_id
),
ads as (
  select distinct on (a.contact_id)
         a.contact_id, a.campaign_name, a.ad_name, a.ad_title, a.photo_url, a.first_referred_at,
         count(*) over (partition by a.contact_id)::int as cnt
    from ad_referrals a
   where a.contact_id in (select contact_id from conv)
   order by a.contact_id, a.first_referred_at asc
),
auto as (
  select conv.id,
         case
           when ea.ending_open then 'ending'
           when rn.conv_id is not null then 'renewed'
           when ea.any_paid then 'paid'
           when ea.conv_id is not null then 'enrolled'
           when s.attended then 'trial_attended'
           when s.upcoming then 'trial_booked'
           when s.absent then 'no_show'
           when s.conv_id is not null then 'trial_booked'
         end as stage,
         case
           when ea.ending_open then ea.ending_date::timestamptz
           when rn.conv_id is not null then rn.renewed_at
           when ea.conv_id is not null then ea.last_enrolled_at
           when s.attended then s.attended_date::timestamptz
           when s.absent and not coalesce(s.upcoming, false) then s.absent_date::timestamptz
           else s.booked_at
         end as stage_at,
         -- newest thing that happened in the data (manual exits older than this lose)
         greatest(ea.last_enrolled_at, s.booked_at, s.attended_date::timestamptz) as last_event_at
    from conv
    left join enr_agg ea on ea.conv_id = conv.id
    left join renew rn on rn.conv_id = conv.id
    left join sess s on s.conv_id = conv.id
)
select conv.id,
       case
         when conv.funnel_manual in ('not_interested', 'unreachable')
              and (auto.last_event_at is null or conv.funnel_manual_at >= auto.last_event_at)
           then conv.funnel_manual
         when auto.stage is not null then auto.stage
         when conv.funnel_manual = 'interested' then 'interested'
         else 'new'
       end,
       case
         when conv.funnel_manual in ('not_interested', 'unreachable')
              and (auto.last_event_at is null or conv.funnel_manual_at >= auto.last_event_at)
           then conv.funnel_manual_at
         when auto.stage is not null then auto.stage_at
         when conv.funnel_manual = 'interested' then conv.funnel_manual_at
         else conv.created_at
       end,
       conv.funnel_manual,
       conv.funnel_manual_by_name,
       conv.funnel_interest_subject_ids,
       conv.created_at,
       ads.campaign_name, ads.ad_name, ads.ad_title, ads.photo_url, ads.first_referred_at, coalesce(ads.cnt, 0),
       coalesce(ac.enrolled, false), coalesce(ac.paid, false), coalesce(ac.revenue, 0)
  from conv
  join auto on auto.id = conv.id
  left join ads on ads.contact_id = conv.contact_id
  left join after_chat ac on ac.conv_id = conv.id;
$function$;

CREATE OR REPLACE FUNCTION public.get_trial_enrolled_after(p_branch_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(booking_id uuid, courses jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with b as (
    select tb.id,
           regexp_replace(coalesce(tb.parent_phone, ''), '\D', '', 'g') as ph,
           (select max(ts.scheduled_date) from trial_sessions ts
             where ts.booking_id = tb.id and ts.attended) as last_trial
      from trial_bookings tb
     where tb.status = 'completed'
       and not tb.is_test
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
  join trial_bookings tb on tb.id = ts.booking_id and not tb.is_test, today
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

CREATE OR REPLACE FUNCTION public.get_events_with_stats(p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result JSON;
BEGIN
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

CREATE OR REPLACE FUNCTION public.get_event_conversion(p_event_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  result JSON;
BEGIN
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
