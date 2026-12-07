-- VEX overseas trips: money is per branch (owner 2026-12-08).
-- Each branch has its own bank account (public.branch_payment_settings.bank_accounts),
-- so a registration remembers its family's branch (= branch of the kids' VEX team)
-- and the parent is shown that branch's account. The per-trip bank columns go away.
alter table vex.trip_registrations add column if not exists branch_id uuid references public.branches(id);
create index if not exists trip_registrations_branch_idx on vex.trip_registrations(branch_id);

alter table vex.trips
  drop column if exists bank_name,
  drop column if exists bank_account_name,
  drop column if exists bank_account_number;
