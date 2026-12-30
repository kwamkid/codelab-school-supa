-- Supabase Security Advisor "rls_disabled_in_public" (email 29 Dec 2026): this backup copy (12 rows: teacher id +
-- subject ids, made 9 Dec 2026, no code reads it) could be read and changed with the public anon key.
-- No policies on purpose = service role only. A new backup table must do the same two lines.
alter table public.backup_teacher_specialties_20261209 enable row level security;
revoke all on public.backup_teacher_specialties_20261209 from anon, authenticated;
