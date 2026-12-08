-- Trial contact history: one row per call/note (was a single trial_bookings.contact_note
-- that every new note overwrote). contact_note stays = what the parent wrote when booking
-- (LIFF form) / legacy note, shown as the first history entry.
create table if not exists public.trial_contact_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.trial_bookings(id) on delete cascade,
  note text not null check (length(btrim(note)) > 0),
  created_by uuid references public.admin_users(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists trial_contact_logs_booking_idx on public.trial_contact_logs (booking_id, created_at desc);

alter table public.trial_contact_logs enable row level security;
-- service role only (API /api/admin/trial/contact-logs stamps the actor)
