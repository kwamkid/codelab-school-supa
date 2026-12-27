-- 20261227_chat_insights_topics.sql
-- "Who asks about what" donut on /marketing/insights (owner 27 Dec 2026).
-- topics = {base, items:[{key,label,rooms,examples[],insight?}]} on the overview row; key -> colour/icon in
-- lib/marketing/content.ts. get_chat_insights = same body as 20261227_chat_insights_content_calendar + 'topics'.

alter table public.chat_insights add column if not exists topics jsonb;

create or replace function public.get_chat_insights()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with p as (
    select pr.*, ch.type as platform,
      coalesce(
        (select m.created_at from chat_messages m where m.id = pr.anchor_message_id),
        (select min(m.created_at) from chat_messages m where m.conversation_id = pr.conversation_id)
      ) as anchor_at
    from chat_insight_proofs pr
    join chat_conversations cv on cv.id = pr.conversation_id
    join chat_channels ch on ch.id = cv.channel_id
  ),
  msgs as (
    select p.id as proof_id, x.*
    from p
    cross join lateral (
      select * from (
        (select m.id, m.created_at, m.direction, m.message_type, m.content
           from chat_messages m
          where m.conversation_id = p.conversation_id and m.created_at < p.anchor_at
          order by m.created_at desc limit p.before_count)
        union all
        (select m.id, m.created_at, m.direction, m.message_type, m.content
           from chat_messages m
          where m.conversation_id = p.conversation_id and m.created_at >= p.anchor_at
          order by m.created_at asc limit p.after_count + 1)
      ) w
    ) x
  ),
  proofs as (
    select p.insight_id, p.sort, jsonb_build_object(
      'id', p.id,
      'conversationId', p.conversation_id,
      'platform', p.platform,
      'note', p.note,
      'messages', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id,
          'at', to_char(m.created_at at time zone 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:MI'),
          'direction', m.direction,
          'type', m.message_type,
          'anchor', m.id = p.anchor_message_id,
          'text', regexp_replace(
                    regexp_replace(coalesce(m.content, ''), '0[0-9][- ]?[0-9]{3,4}[- ]?[0-9]{3,4}', '0XX-XXX-XXXX', 'g'),
                    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '•••@•••', 'g')
        ) order by m.created_at)
        from msgs m where m.proof_id = p.id), '[]'::jsonb)
    ) as j
    from p
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'slug', i.slug, 'title', i.title, 'concern', i.concern,
      'headline', i.headline, 'finding', i.finding, 'numbers', i.numbers, 'topics', i.topics,
      'contentUse', i.content_use, 'ownerNote', i.owner_note, 'asOf', i.as_of,
      'proofs', coalesce((select jsonb_agg(pr.j order by pr.sort) from proofs pr where pr.insight_id = i.id), '[]'::jsonb)
    ) order by i.sort), '[]'::jsonb)
  from chat_insights i;
$$;

revoke execute on function public.get_chat_insights() from public, anon, authenticated;
grant execute on function public.get_chat_insights() to service_role;
