-- Admin test mode for the overseas trip form (owner 2026-12-10):
-- admins open the parent form from the admin app with sample kids; those rows are flagged is_test,
-- parent_id = admin_users.id (one test registration per admin per trip), kept out of counts/exports
-- and removable with "ล้างข้อมูลทดสอบ".
alter table vex.trip_registrations add column if not exists is_test boolean not null default false;
create index if not exists trip_registrations_test_idx on vex.trip_registrations (trip_id) where is_test;
