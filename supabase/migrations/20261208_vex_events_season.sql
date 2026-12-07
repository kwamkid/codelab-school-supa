-- VEX events belong to a season too (owner 2026-12-08), derived from date_start:
-- season = vex.current_season(date_start). Lists default to the current season;
-- the parent portal only ever shows the current season (no season wording there).
alter table vex.events add column if not exists season text references vex.seasons(code);
update vex.events set season = vex.current_season(coalesce(date_start, created_at::date)) where season is null;
alter table vex.events alter column season set not null;
alter table vex.events alter column season set default vex.current_season();

create or replace function vex.events_set_season() returns trigger language plpgsql as $$
begin
  if new.date_start is not null then
    new.season := coalesce(vex.current_season(new.date_start), new.season);
  end if;
  return new;
end $$;
drop trigger if exists events_set_season on vex.events;
create trigger events_set_season before insert or update of date_start on vex.events
  for each row execute function vex.events_set_season();

create index if not exists events_season_idx on vex.events(season);
create index if not exists teams_season_idx on vex.teams(season);
