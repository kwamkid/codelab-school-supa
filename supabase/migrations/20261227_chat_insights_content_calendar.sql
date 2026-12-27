-- 20261227_chat_insights_content_calendar.sql
-- Marketing pages for super_admin (owner 27 Dec 2026):
--   /marketing/insights  — parent pain points found in real chats, each backed by >1 proof
--                          (proof = a window of REAL chat_messages around an anchor, read live)
--   /marketing/calendar  — content calendar (FB + IG posts), optionally linked to an aoosocial draft
-- Server-only: RLS on, no policies, RPC revoked from anon/authenticated (routes use service role).

create table if not exists public.chat_insights (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  sort int not null default 0,
  title text not null,
  concern text,                       -- K1..K8 code from lib/marketing/content.ts (null = overview)
  headline text not null,             -- one-line finding
  finding text not null,              -- what the chats show
  numbers jsonb not null default '[]',-- [{label, value, note?}]
  content_use text,                   -- how to use it in posts
  owner_note text,                    -- owner's correction / open question
  as_of date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_insight_proofs (
  id uuid primary key default gen_random_uuid(),
  insight_id uuid not null references public.chat_insights(id) on delete cascade,
  sort int not null default 0,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  anchor_message_id uuid references public.chat_messages(id) on delete set null, -- null = start of room
  before_count int not null default 2,
  after_count int not null default 6,
  note text not null
);
create index if not exists chat_insight_proofs_insight_idx on public.chat_insight_proofs(insight_id, sort);

create table if not exists public.content_plan_posts (
  id uuid primary key default gen_random_uuid(),
  post_date date not null,
  post_time time not null default '19:00',
  title text not null,
  angle text,                         -- storytelling angle
  funnel text not null check (funnel in ('awareness','interest','decision','action')),
  concerns text[] not null default '{}',
  format text not null default 'single',
  channels text[] not null default '{facebook,instagram}',
  cta text,
  caption text,
  photo_folder text,
  status text not null default 'idea' check (status in ('idea','writing','waiting_photos','draft','scheduled','published')),
  aoosocial_post_id text,
  aoosocial_review_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists content_plan_posts_date_idx on public.content_plan_posts(post_date);

alter table public.chat_insights enable row level security;
alter table public.chat_insight_proofs enable row level security;
alter table public.content_plan_posts enable row level security;

-- All insights with their proofs; each proof carries the real messages around its anchor.
-- Phone numbers / e-mails are masked here so they never leave the database.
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
      'headline', i.headline, 'finding', i.finding, 'numbers', i.numbers,
      'contentUse', i.content_use, 'ownerNote', i.owner_note, 'asOf', i.as_of,
      'proofs', coalesce((select jsonb_agg(pr.j order by pr.sort) from proofs pr where pr.insight_id = i.id), '[]'::jsonb)
    ) order by i.sort), '[]'::jsonb)
  from chat_insights i;
$$;

revoke execute on function public.get_chat_insights() from public, anon, authenticated;
grant execute on function public.get_chat_insights() to service_role;
