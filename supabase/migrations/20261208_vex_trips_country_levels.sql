-- VEX trips: country (ISO code, flag icon in UI) + city + VEX levels (same vex.vex_level enum as teams/events).
-- Replaces the free-text `destination` column (owner 2026-12-08).
alter table vex.trips add column if not exists country_code text;
alter table vex.trips add column if not exists city text;
alter table vex.trips add column if not exists levels vex.vex_level[] not null default '{}';
update vex.trips set country_code = 'CN', city = 'เซี่ยงไฮ้', levels = '{iq_elem,iq_ms}'
  where id = '2c7ad5d5-181f-474a-a01e-724bef34938e';
update vex.trips set city = destination where city is null and destination is not null;
alter table vex.trips drop column if exists destination;
