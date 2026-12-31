-- Central templates of the 3D builder (owner 1 Jan 2027): a published model is a SNAPSHOT row next to the original.
-- template: null = somebody's own model · pending = a student sent it in · live = everybody may look at and copy it · rejected.
-- Nobody works in a template: "copy" makes a new own row. Rules: lib/server/vex-builds.ts.
alter table vex.builds
  add column if not exists template text check (template in ('pending', 'live', 'rejected')),
  add column if not exists source_id uuid references vex.builds(id) on delete set null,
  add column if not exists copied_from text,
  add column if not exists reject_reason text,
  add column if not exists reviewed_by uuid references public.admin_users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

create index if not exists builds_template_idx on vex.builds (template, updated_at desc) where template is not null;
-- one version live and one waiting (or turned down) per original
create unique index if not exists builds_live_source on vex.builds (source_id) where template = 'live';
create unique index if not exists builds_waiting_source on vex.builds (source_id) where template in ('pending', 'rejected');

-- the sample robots are the first templates
update vex.builds set template = 'live', created_by_name = 'CodeLab'
where created_by is null and student_id is null and created_by_name = 'Claude' and template is null;
notify pgrst, 'reload schema';
