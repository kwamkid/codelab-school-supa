-- Trip registrations: staff approve a family's answer before payment opens (owner 2026-12-10).
-- Parent sends the form → staff check with the organiser → approve → the parent sees the payment
-- tab (bank account + slip) on the same link. Approved = parent can no longer edit; staff still can.
alter table vex.trip_registrations
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by_name text;

comment on column vex.trip_registrations.approved_at is 'staff approved this answer → payment opens for the parent; null = waiting for review';
