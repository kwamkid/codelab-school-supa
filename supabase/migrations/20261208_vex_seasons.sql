-- VEX seasons (owner 2026-12-08): a team number is valid for ONE season only — numbers are
-- reused after the season's last day of VEX Worlds. Season boundary = RobotEvents season start
-- (= day after/last day of the previous Worlds). worlds_end comes from the RobotEvents API
-- (events?season[]=<id>&level[]=World); null until RobotEvents publishes that Worlds.
create table if not exists vex.seasons (
  code text primary key,                 -- '2026-2027'
  name text not null,
  starts_on date not null,               -- = previous season's Worlds last day
  worlds_end date,                       -- last day of this season's Worlds (null = not published yet)
  re_season_ids int[] not null default '{}'  -- RobotEvents season ids (VIQRC, V5RC)
);
insert into vex.seasons (code, name, starts_on, worlds_end, re_season_ids) values
  ('2025-2026', 'Mix & Match / Push Back', '2025-04-29', '2026-04-30', '{196,197}'),
  ('2026-2027', 'Level Up / Override',     '2026-04-30', null,         '{203,204}')
on conflict (code) do nothing;

create or replace function vex.current_season(d date default (now() at time zone 'Asia/Bangkok')::date)
returns text language sql stable as $$
  select code from vex.seasons where starts_on <= d order by starts_on desc limit 1
$$;

-- teams belong to a season; the same number may exist again next season
alter table vex.teams add column if not exists season text references vex.seasons(code);
update vex.teams set season = '2026-2027' where season is null;
alter table vex.teams alter column season set not null;
alter table vex.teams alter column season set default vex.current_season();
alter table vex.teams drop constraint if exists teams_team_number_level_key;
alter table vex.teams add constraint teams_number_level_season_key unique (team_number, level, season);

-- a trip is for one season → only kids on that season's teams may register
alter table vex.trips add column if not exists season text references vex.seasons(code);
update vex.trips set season = vex.current_season(coalesce(date_start, (now() at time zone 'Asia/Bangkok')::date)) where season is null;
alter table vex.trips alter column season set not null;
alter table vex.trips alter column season set default vex.current_season();

-- each travelling kid remembers the team (number) they compete for
alter table vex.trip_travelers add column if not exists team_id uuid references vex.teams(id) on delete set null;

revoke all on vex.seasons from anon, authenticated;
grant select, insert, update, delete on vex.seasons to service_role;
