-- VEX trips: detailed packages (owner 2026-12-09, first used for the Yixing / China event)
--   * prices in the organiser's currency (USD…) × fx_rate → baht shown to parents
--   * hotels: stars, distance, map pin (GCJ-02 for China = Amap), breakfast / dinner price, extra-bed %
--   * room types: weekday-specific night prices (price_by_dow {"5":160,"6":180}), breakfasts included
--   * transfers: per person or per family, flight vs train ticket, hotel-guests-only (free rail pickup)
--   * trip_items: generic add-ons (lunch per day, insurance, …) — unit person/kid/adult/family, optional dates
--   * registrations: go together vs kids with the coach, travel dates, several rooms, picks as jsonb,
--     admin adjustments (who pays for a shared room …) and the priced lines snapshot
--   * travellers: 'child' = family follower who is not on a team, tall (≥1.2 m), diet, admin room note
-- No real registrations existed yet → old single-room / all-meals columns are dropped.

alter table vex.trips
  add column if not exists currency text not null default 'THB',
  add column if not exists fx_rate numeric(12,4) not null default 1,
  add column if not exists markup_percent numeric(6,2) not null default 0,
  add column if not exists markup_per_family numeric(12,2) not null default 0,
  add column if not exists venue_name text,
  add column if not exists venue_lat double precision,
  add column if not exists venue_lng double precision,
  add column if not exists notices text,
  add column if not exists refund_terms text;
alter table vex.trips drop column if exists meal_count, drop column if exists meal_price;

alter table vex.trip_hotels
  add column if not exists stars text,
  add column if not exists location_note text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists map_url text,
  add column if not exists breakfast_price numeric(12,2),
  add column if not exists dinner_price numeric(12,2),
  add column if not exists extra_bed_pct numeric(6,2) not null default 50,
  add column if not exists badge text;

alter table vex.trip_room_types
  add column if not exists price_by_dow jsonb not null default '{}'::jsonb,
  add column if not exists breakfast_included int not null default 0,
  add column if not exists extra_bed_allowed boolean not null default true;

alter table vex.trip_transfers
  add column if not exists price_unit text not null default 'family' check (price_unit in ('person','family')),
  add column if not exists ticket_kind text not null default 'flight' check (ticket_kind in ('flight','train')),
  add column if not exists hotel_guests_only boolean not null default false;

create table if not exists vex.trip_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references vex.trips(id) on delete cascade,
  name text not null,
  note text,
  unit text not null default 'person' check (unit in ('person','kid','adult','family')),
  dates date[] not null default '{}',     -- empty = once for the trip; else priced per picked date
  required boolean not null default false, -- auto-counted for everyone (insurance)
  price numeric(12,2) not null default 0,  -- trip currency
  sort_order int not null default 0
);
create index if not exists trip_items_trip_idx on vex.trip_items(trip_id);
alter table vex.trip_items enable row level security;
revoke all on vex.trip_items from anon, authenticated;
grant all on vex.trip_items to service_role;

alter table vex.trip_registrations
  add column if not exists travel_from date,
  add column if not exists travel_to date,
  add column if not exists hotel_id uuid references vex.trip_hotels(id) on delete set null,
  add column if not exists room_picks jsonb not null default '[]'::jsonb,   -- [{room_type_id, qty, extra_beds}]
  add column if not exists breakfast_extra boolean not null default true,
  add column if not exists dinner_dates date[] not null default '{}',
  add column if not exists dinner_qty int not null default 0,
  add column if not exists item_picks jsonb not null default '[]'::jsonb,   -- [{item_id, dates[], qty}]
  add column if not exists adjustments jsonb not null default '[]'::jsonb,  -- admin: [{label, amount}] baht
  add column if not exists admin_note text,
  add column if not exists price_lines jsonb not null default '[]'::jsonb,
  add column if not exists terms_accepted_at timestamptz;
alter table vex.trip_registrations
  drop column if exists room_type_id,
  drop column if exists rooms,
  drop column if exists want_meals;

alter table vex.trip_travelers drop constraint if exists trip_travelers_kind_check;
alter table vex.trip_travelers add constraint trip_travelers_kind_check check (kind in ('kid','adult','child'));
alter table vex.trip_travelers
  add column if not exists tall boolean not null default true,
  add column if not exists diet text,
  add column if not exists room_note text;
