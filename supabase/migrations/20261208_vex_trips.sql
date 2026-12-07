-- VEX overseas trip registration (owner plan 2026-12-07, project/jobs/plans/vex-overseas-trip-form.md)
-- Admin creates a trip → one LIFF link (/liff/trip/<id>) → parents register travellers + options + pay by transfer.
-- Lives in the isolated `vex` schema (service-role only, no RLS policies — same as the rest of vex.*).

create table if not exists vex.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  destination text,
  date_start date,
  date_end date,
  -- parents can edit until this moment; after it the form is read-only
  deadline timestamptz not null,
  is_open boolean not null default true,
  -- info page built from the organizer's PDF/slides (trusted admin HTML, rendered in a sandboxed iframe)
  info_html text,
  coach_fee_per_kid numeric(12,2) not null default 0,
  meal_count int not null default 0,
  meal_price numeric(12,2) not null default 0,
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists vex.trip_hotels (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references vex.trips(id) on delete cascade,
  name text not null,
  note text,
  sort_order int not null default 0
);

create table if not exists vex.trip_room_types (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references vex.trip_hotels(id) on delete cascade,
  name text not null,
  capacity int,
  price_per_night numeric(12,2) not null default 0,
  sort_order int not null default 0
);

-- airport transfers: price is per FAMILY (owner 2026-12-07)
create table if not exists vex.trip_transfers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references vex.trips(id) on delete cascade,
  direction text not null check (direction in ('arrival','departure')),
  city text not null,
  route text,           -- e.g. "PVG สนามบินผู่ตง → โรงแรม"
  schedule_note text,   -- e.g. "รถออกทุก 2 ชม. 08:00–20:00"
  price numeric(12,2) not null default 0,
  min_families int,
  sort_order int not null default 0
);

create table if not exists vex.trip_registrations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references vex.trips(id) on delete cascade,
  parent_id uuid not null,               -- public.parents.id (family)
  parent_accompanies boolean not null default false,
  contact_name text,
  contact_phone text,
  room_type_id uuid references vex.trip_room_types(id) on delete set null,
  rooms int not null default 0,
  check_in date,
  check_out date,
  arrival_transfer_id uuid references vex.trip_transfers(id) on delete set null,
  arrival_flight text,
  arrival_at text,                       -- naive "YYYY-MM-DDTHH:MM" local time (never Date-ify server-side)
  departure_transfer_id uuid references vex.trip_transfers(id) on delete set null,
  departure_flight text,
  departure_at text,
  want_meals boolean not null default false,
  note text,
  total_amount numeric(12,2) not null default 0,  -- server-computed snapshot at last save
  status text not null default 'submitted' check (status in ('submitted','cancelled')),
  updated_by_name text,
  updated_by_line_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_id, parent_id)
);

create table if not exists vex.trip_travelers (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references vex.trip_registrations(id) on delete cascade,
  kind text not null check (kind in ('kid','adult')),
  student_id uuid,                       -- public.students.id for kids
  passport_name text not null,
  passport_number text not null,
  passport_expiry date not null,
  birth_date date not null,
  sort_order int not null default 0
);

-- payments (parent slips) and refunds (admin) — balance = total − confirmed payments + refunds
create table if not exists vex.trip_payments (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references vex.trip_registrations(id) on delete cascade,
  kind text not null default 'payment' check (kind in ('payment','refund')),
  amount numeric(12,2) not null,
  slip_path text,                         -- storage bucket vex-trip-slips (private)
  transferred_at text,                    -- naive local "YYYY-MM-DDTHH:MM"
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  note text,
  created_by_name text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists trip_hotels_trip_idx on vex.trip_hotels(trip_id);
create index if not exists trip_room_types_hotel_idx on vex.trip_room_types(hotel_id);
create index if not exists trip_transfers_trip_idx on vex.trip_transfers(trip_id);
create index if not exists trip_registrations_trip_idx on vex.trip_registrations(trip_id);
create index if not exists trip_travelers_reg_idx on vex.trip_travelers(registration_id);
create index if not exists trip_payments_reg_idx on vex.trip_payments(registration_id);
create index if not exists trip_payments_pending_idx on vex.trip_payments(status) where status = 'pending';

-- keep the vex schema closed to anon/authenticated (service role only)
revoke all on vex.trips, vex.trip_hotels, vex.trip_room_types, vex.trip_transfers,
  vex.trip_registrations, vex.trip_travelers, vex.trip_payments from anon, authenticated;
grant all on vex.trips, vex.trip_hotels, vex.trip_room_types, vex.trip_transfers,
  vex.trip_registrations, vex.trip_travelers, vex.trip_payments to service_role;

-- private bucket for transfer slips (admin views via signed URL)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vex-trip-slips', 'vex-trip-slips', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
