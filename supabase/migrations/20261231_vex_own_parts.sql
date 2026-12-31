-- Our own parts in the 3D builder: made in Fusion, Onshape … and imported (owner 31 Dec 2026).
-- Files sit beside the VEX ones in the private bucket `vex-parts`: glb/<id>.glb · thumbs/<id>.webp (png on browsers that cannot write webp).
-- id = <set>_own-<10 hex>. A row is never deleted: saved models may use it. `hidden` = not offered any more.
create table if not exists vex.own_parts (
  id text primary key check (id ~ '^(iq|go|v5)_own-[0-9a-f]{10}$'),
  system text not null check (system in ('iq', 'go', 'v5')),
  name text not null,
  dim jsonb not null,
  sig jsonb,
  hex text,
  hidden boolean not null default false,
  source text,
  created_by uuid references public.admin_users(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now()
);
alter table vex.own_parts enable row level security;
grant all on vex.own_parts to service_role;
create index if not exists own_parts_created_by_idx on vex.own_parts (created_by);

update storage.buckets
set allowed_mime_types = array['model/gltf-binary', 'image/webp', 'image/png', 'application/json']
where id = 'vex-parts';
