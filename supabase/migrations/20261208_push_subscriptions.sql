-- Web Push (PWA) — one row per device/browser (aoo-techstack/pwa-push). Service role only.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references public.admin_users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_admin_idx on public.push_subscriptions (admin_user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Bell list (notifications) gets new online trial bookings (notifyStaff in lib/server/staff-notify.ts)
alter type public.notification_type add value if not exists 'trial_booking';
