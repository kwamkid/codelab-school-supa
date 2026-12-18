-- VEX Hub (vex-scout app) — Web Push for followed teams.
-- Lives in the CodeLab Supabase but is a separate app: tables are prefixed
-- vexhub_ and reachable by the service role only (vex-scout server routes).

-- One row per browser/device that turned notifications on.
create table if not exists public.vexhub_push_subscriptions (
  endpoint        text primary key,
  p256dh          text not null,
  auth            text not null,
  -- Followed teams: [{ "number": "2989A", "program": "V5RC" }, …]
  teams           jsonb not null default '[]'::jsonb,
  notify_results  boolean not null default true,   -- score after each match
  notify_next     boolean not null default true,   -- ~15 min before the next match
  lang            text not null default 'th',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- What was already pushed, so the cron never repeats a notification.
create table if not exists public.vexhub_push_sent (
  endpoint  text not null references public.vexhub_push_subscriptions(endpoint) on delete cascade,
  match_id  bigint not null,
  kind      text not null check (kind in ('result', 'next')),
  sent_at   timestamptz not null default now(),
  primary key (endpoint, match_id, kind)
);

create index if not exists vexhub_push_sent_sent_at_idx on public.vexhub_push_sent (sent_at);

-- Service role only: RLS on with no policies, and no grants to the browser roles.
alter table public.vexhub_push_subscriptions enable row level security;
alter table public.vexhub_push_sent enable row level security;
revoke all on public.vexhub_push_subscriptions from anon, authenticated;
revoke all on public.vexhub_push_sent from anon, authenticated;
grant all on public.vexhub_push_subscriptions to service_role;
grant all on public.vexhub_push_sent to service_role;
