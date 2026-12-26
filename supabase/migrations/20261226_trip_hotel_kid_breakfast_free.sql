-- Per-hotel rule "kids under 1.2 m eat breakfast free" (owner 2026-12-26: only some hotels do this).
-- Before, every hotel counted only people >= 1.2 m for extra breakfast. Existing hotels that sell
-- extra breakfast keep that behaviour; new hotels start off (everyone counts) until the admin ticks it.
alter table vex.trip_hotels add column if not exists kid_breakfast_free boolean not null default false;
update vex.trip_hotels set kid_breakfast_free = true where breakfast_price is not null;
