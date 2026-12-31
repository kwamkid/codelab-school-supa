-- VEX parts library + 3D builder (owner 31 Dec 2026)
-- Models are VEX Robotics / Onshape CAD: educational use only → PRIVATE bucket, staff read signed URLs
-- from /api/admin/vex/parts. Files: parts.json (catalogue) · glb/<id>.glb · thumbs/<id>.webp
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vex-parts', 'vex-parts', false, 5242880, array['model/gltf-binary','image/webp','application/json'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- One saved model of the builder. `data` = { v: 1, parts: [{ id, p: [x,y,z], q: [x,y,z,w] }] } (mm).
-- vex.* schema: service role only, no RLS policies.
create table if not exists vex.builds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  data jsonb not null default '{"v":1,"parts":[]}'::jsonb,
  part_count int not null default 0,
  created_by uuid references public.admin_users(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table vex.builds enable row level security;
grant all on vex.builds to service_role;
create index if not exists builds_updated_idx on vex.builds (updated_at desc);
