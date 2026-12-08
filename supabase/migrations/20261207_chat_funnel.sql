-- Chat sales funnel for courses + ad source per chat (7 Dec 2026)
--
-- Stages (in order): new → interested → trial_booked → trial_attended → enrolled
--                    → paid → ending → renewed
-- Exits: not_interested · unreachable (admin) · no_show (auto: missed the trial, nothing upcoming)
--
-- Only `interested` and the two manual exits are set by an admin (columns below).
-- Everything else is derived from real data, because admins rarely press status
-- buttons (see executive-report notes): trial_bookings (by conversation link or
-- family phone digits) → trial_sessions → enrollments (by parent) → classes.
-- Family of a chat = chat_contacts.parent_id + parents whose LINE id is this chat
-- (primary or a parent_line_recipients account).
-- A manual exit wins only if nothing newer happened in the data after it.

alter table public.chat_conversations
  add column if not exists funnel_manual text
    check (funnel_manual in ('interested', 'not_interested', 'unreachable')),
  add column if not exists funnel_manual_at timestamptz,
  add column if not exists funnel_manual_by_name text,
  add column if not exists funnel_interest_subject_ids uuid[] not null default '{}';

create index if not exists idx_trial_bookings_phone_digits
  on public.trial_bookings ((regexp_replace(coalesce(parent_phone, ''), '\D', '', 'g')));
create index if not exists idx_ad_referrals_campaign_name on public.ad_referrals (campaign_name);

create or replace function public.chat_funnel_rows(p_conversation_ids uuid[] default null)
returns table (
  conversation_id uuid,
  stage text,
  stage_at timestamptz,
  manual text,
  manual_by_name text,
  interest_subject_ids uuid[],
  chat_started_at timestamptz,
  ad_campaign text,
  ad_name text,
  ad_title text,
  ad_photo text,
  ad_first_at timestamptz,
  ad_count int,
  enrolled_after_chat boolean,
  paid_after_chat boolean,
  revenue_after_chat numeric
)
language sql stable security definer set search_path = public as $$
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
    from conv join trial_bookings tb on tb.id = conv.trial_booking_id and tb.status <> 'cancelled'
  union
  select fp.conv_id, tb.id, tb.created_at
    from fam_phone fp
    join trial_bookings tb
      on fp.phone is not null and length(fp.phone) >= 9
     and regexp_replace(coalesce(tb.parent_phone, ''), '\D', '', 'g') = fp.phone
     and tb.status <> 'cancelled'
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
$$;

revoke all on function public.chat_funnel_rows(uuid[]) from public, anon;
grant execute on function public.chat_funnel_rows(uuid[]) to authenticated, service_role;

-- chat_funnel_rows bypasses RLS (security definer) → internal only; callers below check staff.
revoke execute on function public.chat_funnel_rows(uuid[]) from authenticated;

create or replace function public.funnel_assert_staff()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not coalesce(public.is_staff(), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

-- Stage + ad for the chats on screen (chat list / room). Staff only.
create or replace function public.get_chat_funnel(p_conversation_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.funnel_assert_staff();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'conversationId', r.conversation_id, 'stage', r.stage, 'stageAt', r.stage_at,
      'manual', r.manual, 'manualByName', r.manual_by_name, 'interestSubjectIds', r.interest_subject_ids,
      'adCampaign', r.ad_campaign, 'adName', r.ad_name, 'adTitle', r.ad_title, 'adPhoto', r.ad_photo,
      'adFirstAt', r.ad_first_at, 'adCount', r.ad_count))
      from public.chat_funnel_rows(p_conversation_ids) r
  ), '[]'::jsonb);
end $$;

-- Chats in a stage and/or from a campaign, across the whole DB (list filters). Staff only.
create or replace function public.get_chat_funnel_ids(p_stage text default null, p_campaign text default null, p_limit int default 300)
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  perform public.funnel_assert_staff();
  return coalesce((
    select array_agg(x.conversation_id) from (
      select r.conversation_id
        from public.chat_funnel_rows(null) r
        join public.chat_conversations v on v.id = r.conversation_id
       where (p_stage is null or r.stage = p_stage)
         and (p_campaign is null or r.ad_campaign = p_campaign)
       order by v.last_message_at desc nulls last
       limit greatest(1, least(coalesce(p_limit, 300), 500))
    ) x
  ), '{}');
end $$;

-- Campaign names for the filter dropdown. Staff only.
create or replace function public.get_chat_ad_campaigns()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.funnel_assert_staff();
  return coalesce((
    select jsonb_agg(jsonb_build_object('name', campaign_name, 'chats', n) order by last_at desc)
      from (select campaign_name, count(distinct contact_id) n, max(first_referred_at) last_at
              from public.ad_referrals where campaign_name is not null group by campaign_name) t
  ), '[]'::jsonb);
end $$;

-- Report: chats that STARTED in [p_from, p_to] (Bangkok dates; an ad click counts as the start
-- when it came later than the chat row), grouped by campaign + ad, with how far each got.
-- "reached" counts are cumulative (a paid family also counts as booked/attended/enrolled).
-- enrolled/paid/revenue count only enrollments made after the chat started (old students
-- clicking an ad must not inflate the ad).
create or replace function public.get_chat_funnel_report(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  result jsonb;
begin
  perform public.funnel_assert_staff();
  with base as (
    select r.*,
           (coalesce(greatest(r.ad_first_at, r.chat_started_at), r.chat_started_at) at time zone 'Asia/Bangkok')::date as started_on,
           case r.stage
             when 'new' then 0 when 'not_interested' then 0 when 'unreachable' then 0
             when 'interested' then 1 when 'trial_booked' then 2 when 'no_show' then 2
             when 'trial_attended' then 3 when 'enrolled' then 4 when 'paid' then 5
             when 'ending' then 6 when 'renewed' then 7 else 0 end as rank
      from public.chat_funnel_rows(null) r
      join public.chat_conversations v on v.id = r.conversation_id
      join public.chat_contacts c on c.id = v.contact_id
     where not coalesce(c.is_group, false)
  ),
  cohort as (
    select * from base where started_on between p_from and p_to
  ),
  grouped as (
    select coalesce(ad_campaign, '') as campaign, coalesce(ad_name, ad_title, '') as ad,
           count(*) as chats,
           count(*) filter (where rank >= 1 or interest_subject_ids <> '{}') as interested,
           count(*) filter (where rank >= 2) as booked,
           count(*) filter (where rank >= 3) as attended,
           count(*) filter (where enrolled_after_chat) as enrolled,
           count(*) filter (where paid_after_chat) as paid,
           count(*) filter (where stage in ('not_interested', 'unreachable', 'no_show')) as lost,
           sum(revenue_after_chat) as revenue
      from cohort group by 1, 2
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'totals', (select jsonb_build_object(
        'chats', count(*),
        'fromAds', count(*) filter (where ad_campaign is not null),
        'interested', count(*) filter (where rank >= 1 or interest_subject_ids <> '{}'),
        'booked', count(*) filter (where rank >= 2),
        'attended', count(*) filter (where rank >= 3),
        'enrolled', count(*) filter (where enrolled_after_chat),
        'paid', count(*) filter (where paid_after_chat),
        'lost', count(*) filter (where stage in ('not_interested', 'unreachable', 'no_show')),
        'revenue', coalesce(sum(revenue_after_chat), 0)) from cohort),
    'byStage', (select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb)
                  from (select stage, count(*) n from cohort group by stage) s),
    'rows', (select coalesce(jsonb_agg(to_jsonb(g) order by g.chats desc), '[]'::jsonb) from grouped g)
  ) into result;
  return result;
end $$;

revoke all on function public.get_chat_funnel_report(date, date) from public, anon;
revoke all on function public.get_chat_funnel(uuid[]) from public, anon;
revoke all on function public.get_chat_funnel_ids(text, text, int) from public, anon;
revoke all on function public.get_chat_ad_campaigns() from public, anon;
grant execute on function public.get_chat_funnel(uuid[]) to authenticated, service_role;
grant execute on function public.get_chat_funnel_ids(text, text, int) to authenticated, service_role;
grant execute on function public.get_chat_ad_campaigns() to authenticated, service_role;
grant execute on function public.get_chat_funnel_report(date, date) to service_role;
