-- /reports/chat-admins — how fast and how well each admin answers chat + who let chats slip (owner 8 Dec 2026)
-- Port of aoocommerce 20270222 / 20270222b / 20270222d (chat_reply_turns + chat_message_needs_reply), one company,
-- one chat_messages table.
--
-- A "turn" = a customer burst: the first inbound message after the room's last outbound one.
-- Its reply = the first outbound message after it. Replies are looked for up to 7 days past the range end.
--   • who answered = chat_messages.sender_id when it is an admin_users.id (sent from /chat)
--     anything else (FB page echo from Business Suite) = "ตอบนอกแอป" (replied_by null)
--   • an outbound with no admin inside a minute of the customer = platform auto-reply → not an answer
--   • LINE group rooms are skipped (parents talk to each other there, not a support queue)
-- No reply → split by chat_message_needs_reply(): closing words / stickers / emoji = no reply needed;
-- anything else = missed. "Who let it slip" = the admin who last answered that room before the turn
-- (else chat_conversations.assigned_to); none = nobody owned the room.
-- Times in Asia/Bangkok.
--
-- ROLLBACK:
--   drop function if exists public.get_chat_export(date, date, text[], uuid, boolean, integer);
--   drop function if exists public.get_chat_missed_turns(date, date, text[], text, integer);
--   drop function if exists public.get_chat_admin_report(date, date, text[]);
--   drop function if exists public.chat_reply_turns(date, date, text[]);
--   drop function if exists public.chat_message_needs_reply(text, text);
--   drop function if exists public.collapse_letter_runs(text);

-- '(.)\1{2,}' → '\1' without a back-reference (Postgres runs that regex at ~3 ms per text; this ~0.6 ms)
create or replace function public.collapse_letter_runs(p text)
returns text
language sql immutable strict parallel safe
as $$
  select coalesce(string_agg(case when r.cnt >= 3 then r.c else repeat(r.c, r.cnt) end, '' order by r.first_i), '')
    from (
      select x.c, min(x.i) as first_i, count(*)::integer as cnt
        from (select s.c, s.i, s.i - row_number() over (partition by s.c order by s.i) as island
                from string_to_table(p, null) with ordinality s(c, i)) x
       group by x.c, x.island
    ) r
$$;

-- Does this customer message need an answer? "unsure = yes".
--   1. by kind: sticker / system / template = no · image/video/file/audio/location with no words = yes (slip, photo)
--   2. normalise: lower · Thai/latin/digits only · squash stretched letters · strip polite endings + filler
--   3. what is left must be a closing word (ขอบคุณ · ok/โอเค · ได้ · รับทราบ · อ๋อ · 555 …) and ≤ 20 letters
create or replace function public.chat_message_needs_reply(p_type text, p_content text)
returns boolean
language plpgsql immutable
set search_path = public
as $$
declare
  t text := lower(coalesce(p_content, ''));
begin
  if p_type in ('sticker', 'system', 'template') then return false; end if;
  t := regexp_replace(t, '\[(สติกเกอร์|sticker|ตอบกลับสตอรี่|กล่าวถึงในสตอรี่)\]', '', 'g');
  t := regexp_replace(t, '[^ก-๙a-z0-9]', '', 'g');
  if t = '' then
    return p_type in ('image', 'video', 'file', 'audio', 'location');
  end if;
  if p_type in ('file', 'video', 'audio', 'location') then return true; end if; -- content = file name, not words
  if length(t) > 120 then return true; end if;
  t := public.collapse_letter_runs(t);
  t := regexp_replace(t, '(ครับผม|คร[ัั]?[บปพฟ]|คร้า[บป]|คั[บปพฟ]|ค้า[บป]|ค[่้]?ะ|ค[่้]?า|คะ|จ[้่]?[าะ]|จ้|น[ะ้]า?|ฮะ|ฮั[บป]|เด้อ|มากๆ|มาก|เลย|ๆ|krub|krab|khrap|kub|kha|ka|na)', '', 'g');
  if t = '' then return false; end if;
  if length(t) > 20 then return true; end if;
  return not (t ~ '^(ขอบ(คุ|พระคุ|ใจ)[ณนง]*|thank(s|you|u)?|thx|ty|tq|ok(ay|e)?|โอ[เ]?ค(ร|ช)?|เค|ได้|รับทราบ|ทราบแล้ว|อ[๋่]?อ|โอ[้]?|5+|ดีมาก|เยี่ยม|สวัสดี)+$');
end;
$$;

create or replace function public.chat_reply_turns(p_from date, p_to date, p_channels text[] default null)
returns table (
  channel text, conversation_id uuid, asked_at timestamptz, replied_at timestamptz, replied_by uuid,
  answered boolean, needs_reply boolean, preview text, msgs integer, owner_id uuid
)
language plpgsql stable
set search_path = public
set plan_cache_mode = force_custom_plan
as $$
#variable_conflict use_column
declare
  v_from timestamptz := (p_from::timestamp at time zone 'Asia/Bangkok');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Bangkok');
  v_reach timestamptz := ((p_to + 8)::timestamp at time zone 'Asia/Bangkok');
begin
  return query
  with msgs as (
    select ch.type as channel, m.conversation_id, m.created_at as at, m.direction, m.message_type, m.content,
           au.id as admin_id
      from chat_messages m
      join chat_conversations c on c.id = m.conversation_id
      join chat_contacts ct on ct.id = c.contact_id
      join chat_channels ch on ch.id = c.channel_id
      left join admin_users au on m.direction = 'outbound' and au.id::text = m.sender_id
     where m.created_at >= v_from and m.created_at < v_reach
       and m.message_type is distinct from 'system'
       and coalesce(ct.is_group, false) = false
       and (m.direction = 'inbound' or m.status is distinct from 'failed')
       and (p_channels is null or ch.type = any(p_channels))
  ),
  lagged as (
    select msgs.*,
           lag(msgs.direction) over w as prev_direction,
           lag(msgs.at) over w as prev_at
      from msgs
    window w as (partition by msgs.conversation_id order by msgs.at, msgs.direction)
  ),
  picked as (
    select * from lagged
     where not (lagged.direction = 'outbound' and lagged.admin_id is null and lagged.prev_direction = 'inbound'
                and lagged.at - lagged.prev_at < interval '1 minute')
  ),
  seq as (
    select picked.*, sum(case when picked.direction = 'outbound' then 1 else 0 end)
             over (partition by picked.conversation_id order by picked.at, picked.direction rows unbounded preceding) as g
      from picked
  ),
  bursts as (
    select seq.channel, seq.conversation_id, seq.g, min(seq.at) as asked_at,
           -- (type, content) pairs kept so the rules only run on unanswered turns
           array_agg(seq.message_type order by seq.at) as types,
           array_agg(coalesce(seq.content, '') order by seq.at) as texts,
           left(string_agg(case when coalesce(seq.content, '') <> '' then seq.content else '[' || seq.message_type || ']' end,
                           ' · ' order by seq.at), 300) as preview,
           count(*)::integer as msgs
      from seq where seq.direction = 'inbound'
     group by 1, 2, 3
  ),
  replies as (
    select seq.conversation_id, seq.g, seq.at, seq.admin_id from seq where seq.direction = 'outbound'
  ),
  joined as (
    select b.*, r.at as replied_at, r.admin_id as replied_by, r.at is not null as answered
      from bursts b
      left join replies r on r.conversation_id = b.conversation_id and r.g = b.g + 1
     where b.asked_at >= v_from and b.asked_at < v_to
  )
  select j.channel, j.conversation_id, j.asked_at, j.replied_at, j.replied_by, j.answered,
         case when j.answered then true
              else exists (select 1 from unnest(j.types, j.texts) u(ty, tx) where public.chat_message_needs_reply(u.ty, u.tx)) end,
         j.preview, j.msgs,
         case when j.answered then null else coalesce(
           (select au.id from chat_messages m2 join admin_users au on au.id::text = m2.sender_id
             where m2.conversation_id = j.conversation_id and m2.direction = 'outbound' and m2.created_at < j.asked_at
             order by m2.created_at desc limit 1),
           (select c.assigned_to from chat_conversations c where c.id = j.conversation_id)) end
    from joined j;
end;
$$;

-- Business hours for reply time (owner 8 Dec 2026: count only when the team is working).
-- settings.key='chat_hours' = {"open":"08:30","close":"21:00","days":[0,1,2,3,4,5,6]} (dow: 0 = Sunday), Bangkok time.
-- Default 08:30–21:00 every day (owner 8 Dec 2026: open daily). Edited from the report page. No row → wall-clock seconds.
insert into public.settings (key, value, description)
select 'chat_hours', '{"open":"08:30","close":"21:00","days":[0,1,2,3,4,5,6]}'::jsonb,
       'Chat team working hours — reply time in /reports/chat-admins counts only inside them'
 where not exists (select 1 from public.settings where key = 'chat_hours');

create or replace function public.chat_business_seconds(p_a timestamptz, p_b timestamptz, p_hours jsonb)
returns numeric
language sql immutable
set search_path = public
as $$
  select case
    when p_a is null or p_b is null then null
    when p_hours is null then extract(epoch from p_b - p_a)
    when p_b <= p_a then 0
    else coalesce((
      select sum(greatest(0, extract(epoch from
               least(s.b_loc, d + (p_hours->>'close')::time) - greatest(s.a_loc, d + (p_hours->>'open')::time))))
        from (select p_a at time zone 'Asia/Bangkok' as a_loc, p_b at time zone 'Asia/Bangkok' as b_loc) s,
             generate_series(date_trunc('day', s.a_loc), date_trunc('day', s.b_loc), interval '1 day') d
       where extract(dow from d)::int in (select jsonb_array_elements_text(p_hours->'days')::int)
    ), 0)
  end
$$;

-- One round trip for the page: summary cards + per admin + per hour + per weekday
create or replace function public.get_chat_admin_report(p_from date, p_to date, p_channels text[] default null)
returns jsonb
language plpgsql stable
set search_path = public
set plan_cache_mode = force_custom_plan
as $$
declare
  v_from timestamptz := (p_from::timestamp at time zone 'Asia/Bangkok');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Bangkok');
  v jsonb;
  v_hours jsonb := (select value from public.settings where key = 'chat_hours');
begin
  with t as materialized (
    select x.*, public.chat_business_seconds(x.asked_at, x.replied_at, v_hours) as sec
      from public.chat_reply_turns(p_from, p_to, p_channels) x
  ),
  summary as (
    select jsonb_build_object(
      'turns', count(*),
      'answered', count(*) filter (where answered),
      'answeredInApp', count(*) filter (where answered and replied_by is not null),
      'outside', count(*) filter (where answered and replied_by is null),
      'missed', count(*) filter (where not answered and needs_reply),
      'noReplyNeeded', count(*) filter (where not answered and not needs_reply),
      'within5m', count(*) filter (where answered and sec <= 300),
      'medianSec', round((percentile_cont(0.5) within group (order by sec) filter (where answered))::numeric, 0),
      'rooms', count(distinct conversation_id)
    ) as j from t
  ),
  ans as (
    select replied_by as admin_id, count(*) as answered,
           count(*) filter (where sec <= 300) as within5m,
           count(*) filter (where sec > 3600) as over1h,
           round((percentile_cont(0.5) within group (order by sec))::numeric, 0) as median_sec,
           round(avg(sec)::numeric, 0) as avg_sec,
           count(distinct conversation_id) as rooms
      from t where answered and replied_by is not null group by replied_by
  ),
  missed as (
    select owner_id as admin_id, count(*) as missed from t where not answered and needs_reply group by owner_id
  ),
  sent as (
    select au.id as admin_id, count(*) as messages
      from chat_messages m join admin_users au on au.id::text = m.sender_id
      join chat_conversations c on c.id = m.conversation_id join chat_channels ch on ch.id = c.channel_id
     where m.direction = 'outbound' and m.created_at >= v_from and m.created_at < v_to
       and m.status is distinct from 'failed' and (p_channels is null or ch.type = any(p_channels))
     group by au.id
  ),
  people as (
    select admin_id from ans union select admin_id from missed union select admin_id from sent
  ),
  admins as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'adminId', p.admin_id,
             'name', case when p.admin_id is null then null else coalesce(nullif(au.nickname, ''), au.display_name, au.email) end,
             'answered', coalesce(a.answered, 0), 'within5m', coalesce(a.within5m, 0), 'over1h', coalesce(a.over1h, 0),
             'medianSec', a.median_sec, 'avgSec', a.avg_sec, 'rooms', coalesce(a.rooms, 0),
             'messages', coalesce(s.messages, 0), 'missed', coalesce(mi.missed, 0)
           ) order by (p.admin_id is null), coalesce(a.answered, 0) desc), '[]'::jsonb) as j
      from people p
      left join ans a on a.admin_id is not distinct from p.admin_id
      left join missed mi on mi.admin_id is not distinct from p.admin_id
      left join sent s on s.admin_id is not distinct from p.admin_id
      left join admin_users au on au.id = p.admin_id
  ),
  buckets as (
    select 'hour' as kind, extract(hour from asked_at at time zone 'Asia/Bangkok')::int as b, t.* from t
    union all
    select 'weekday', extract(isodow from asked_at at time zone 'Asia/Bangkok')::int, t.* from t
  ),
  grouped as (
    select kind, b, count(*) as turns, count(*) filter (where answered) as answered,
           count(*) filter (where not answered and needs_reply) as missed,
           count(*) filter (where answered and sec <= 300) as within5m,
           round((percentile_cont(0.5) within group (order by sec) filter (where answered))::numeric, 0) as median_sec
      from buckets group by kind, b
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'businessHours', v_hours,
    'summary', (select j from summary),
    'admins', (select j from admins),
    'hours', coalesce((select jsonb_agg(jsonb_build_object('bucket', b, 'turns', turns, 'answered', answered, 'missed', missed,
                        'within5m', within5m, 'medianSec', median_sec) order by b) from grouped where kind = 'hour'), '[]'::jsonb),
    'weekdays', coalesce((select jsonb_agg(jsonb_build_object('bucket', b, 'turns', turns, 'answered', answered, 'missed', missed,
                        'within5m', within5m, 'medianSec', median_sec) order by b) from grouped where kind = 'weekday'), '[]'::jsonb)
  ) into v;
  return v;
end;
$$;

-- Missed questions (no reply and one was needed) — newest first, optionally for one owner ('none' = nobody's room)
create or replace function public.get_chat_missed_turns(
  p_from date, p_to date, p_channels text[] default null, p_owner text default null, p_limit integer default 300
)
returns jsonb
language sql stable
set search_path = public
as $$
  select coalesce(jsonb_agg(x order by x.asked_at desc), '[]'::jsonb)
    from (
      select t.conversation_id as "conversationId", t.channel, t.asked_at, t.asked_at as "askedAt", t.preview, t.msgs,
             t.owner_id as "ownerId",
             coalesce(nullif(au.nickname, ''), au.display_name) as "ownerName",
             ct.display_name as "contactName", ct.avatar_url as "avatarUrl"
        from public.chat_reply_turns(p_from, p_to, p_channels) t
        join chat_conversations c on c.id = t.conversation_id
        join chat_contacts ct on ct.id = c.contact_id
        left join admin_users au on au.id = t.owner_id
       where not t.answered and t.needs_reply
         and (p_owner is null or (p_owner = 'none' and t.owner_id is null) or t.owner_id::text = p_owner)
       order by t.asked_at desc
       limit greatest(1, least(p_limit, 1000))
    ) x
$$;

-- Transcript rows for the "export for AI" page: every message of 1:1 rooms that had a message in the range.
-- p_admin = only rooms that admin answered in the range · capped at p_limit messages (newest rooms first).
create or replace function public.get_chat_export(
  p_from date, p_to date, p_channels text[] default null, p_admin uuid default null,
  p_include_groups boolean default false, p_limit integer default 20000
)
returns table (
  conversation_id uuid, channel text, contact_name text, at timestamptz, direction text,
  sender text, message_type text, content text
)
language sql stable
set search_path = public
as $$
  with rooms as (
    select c.id
      from chat_conversations c
      join chat_contacts ct on ct.id = c.contact_id
      join chat_channels ch on ch.id = c.channel_id
     where (p_channels is null or ch.type = any(p_channels))
       and (p_include_groups or coalesce(ct.is_group, false) = false)
       and exists (select 1 from chat_messages m where m.conversation_id = c.id
                     and m.created_at >= (p_from::timestamp at time zone 'Asia/Bangkok')
                     and m.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Bangkok')
                     and (p_admin is null or (m.direction = 'outbound' and m.sender_id = p_admin::text)))
  ),
  rows_ as (
    select m.conversation_id, ch.type as channel, ct.display_name as contact_name, m.created_at as at, m.direction,
           case when m.direction = 'inbound' then coalesce(m.sender_name, ct.display_name)
                else coalesce(nullif(au.nickname, ''), au.display_name, 'ตอบนอกแอป') end as sender,
           m.message_type, m.content,
           max(m.created_at) over (partition by m.conversation_id) as last_at
      from chat_messages m
      join rooms r on r.id = m.conversation_id
      join chat_conversations c on c.id = m.conversation_id
      join chat_contacts ct on ct.id = c.contact_id
      join chat_channels ch on ch.id = c.channel_id
      left join admin_users au on m.direction = 'outbound' and au.id::text = m.sender_id
     where m.created_at >= (p_from::timestamp at time zone 'Asia/Bangkok')
       and m.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Bangkok')
       and m.message_type is distinct from 'system'
       and (m.direction = 'inbound' or m.status is distinct from 'failed')
  )
  select conversation_id, channel, contact_name, at, direction, sender, message_type, content
    from rows_
   order by last_at desc, conversation_id, at
   limit greatest(1, least(p_limit, 50000))
$$;

revoke execute on function public.collapse_letter_runs(text) from public, anon, authenticated;
revoke execute on function public.chat_business_seconds(timestamptz, timestamptz, jsonb) from public, anon, authenticated;
revoke execute on function public.chat_message_needs_reply(text, text) from public, anon, authenticated;
revoke execute on function public.chat_reply_turns(date, date, text[]) from public, anon, authenticated;
revoke execute on function public.get_chat_admin_report(date, date, text[]) from public, anon, authenticated;
revoke execute on function public.get_chat_missed_turns(date, date, text[], text, integer) from public, anon, authenticated;
revoke execute on function public.get_chat_export(date, date, text[], uuid, boolean, integer) from public, anon, authenticated;
grant execute on function public.collapse_letter_runs(text) to service_role;
grant execute on function public.chat_business_seconds(timestamptz, timestamptz, jsonb) to service_role;
grant execute on function public.chat_message_needs_reply(text, text) to service_role;
grant execute on function public.chat_reply_turns(date, date, text[]) to service_role;
grant execute on function public.get_chat_admin_report(date, date, text[]) to service_role;
grant execute on function public.get_chat_missed_turns(date, date, text[], text, integer) to service_role;
grant execute on function public.get_chat_export(date, date, text[], uuid, boolean, integer) to service_role;
