-- VEX Hub (vex.codelabthailand.com): shared snapshot of RobotEvents data per
-- event, so screens read ONE row set instead of ~20 RobotEvents calls.
-- Refreshed in the background (cron every minute for live events, or on read
-- when older than the app's DATA_AGE). Server (service role) only.

create table if not exists public.vexhub_event_cache (
  event_id         bigint      not null,
  -- event | matches | rankings | teams | skills | awards
  part             text        not null,
  data             jsonb       not null,
  fetched_at       timestamptz not null default now(),
  -- Refresh lock: one server refreshes a part at a time.
  refreshing_until timestamptz,
  primary key (event_id, part),
  constraint vexhub_event_cache_part_check
    check (part in ('event', 'matches', 'rankings', 'teams', 'skills', 'awards'))
);

create index if not exists vexhub_event_cache_fetched_at_idx
  on public.vexhub_event_cache (fetched_at);

alter table public.vexhub_event_cache enable row level security;

revoke all on public.vexhub_event_cache from anon, authenticated;
grant select, insert, update, delete on public.vexhub_event_cache to service_role;
