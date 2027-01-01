-- VEX Hub (vex.codelabthailand.com): stored answers that are not about ONE
-- event (that is vexhub_event_cache): a team's season, a team's event list,
-- the list of CodeLab events. Screens read the stored row at once; a row past
-- expires_at is rebuilt from RobotEvents in the background.
-- Server (service role) only.

create table if not exists public.vexhub_doc_cache (
  -- season:<team>:<program>:<season id> | search:<team> | school-events
  key              text        primary key,
  data             jsonb       not null,
  fetched_at       timestamptz not null default now(),
  expires_at       timestamptz not null,
  -- Refresh lock: one server rebuilds a row at a time.
  refreshing_until timestamptz
);

alter table public.vexhub_doc_cache enable row level security;

revoke all on public.vexhub_doc_cache from anon, authenticated;
grant select, insert, update, delete on public.vexhub_doc_cache to service_role;

notify pgrst, 'reload schema';
