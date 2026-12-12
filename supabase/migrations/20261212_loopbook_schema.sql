-- LoopBook (separate app: ~/Projects/codelab/loopbook, loopbook.codelabthailand.com)
-- lives in this project as its own schema (owner 2026-12-12: "use app.codelab, keep it separate").
--
-- Isolation:
--   * tables in schema `loopbook`, NOT exposed to PostgREST; RLS on with no policies;
--     anon/authenticated have no table grants → the only door is the public.lb_* RPCs below.
--   * every lb_* RPC is SECURITY DEFINER, checks auth.uid() and team membership itself,
--     and is revoked from anon. LoopBook users are not CodeLab staff (is_staff() = false),
--     so they cannot read CodeLab data (see 20261212_staff_rpc_guard).
--   * media: private bucket `loopbook-media`, first path segment = team id, members only.
-- Spec: codelab-school-supa/dev-plan/loopbook.md

create schema if not exists loopbook;
revoke all on schema loopbook from public, anon, authenticated;

-- ── tables ──────────────────────────────────────────────────────────────────
create table loopbook.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  theme text not null default 'play',
  terms_version text,            -- privacy notice version accepted
  terms_at timestamptz,
  guardian_ack boolean not null default false,  -- "a parent/guardian has read it" (minors)
  created_at timestamptz not null default now()
);

create table loopbook.teams (
  id uuid primary key,
  name text not null check (length(trim(name)) between 1 and 60),
  logo_path text,
  tone text not null default 'bg-stage-build',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table loopbook.team_members (
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  removed_by uuid references auth.users(id),
  primary key (team_id, user_id)
);
create index on loopbook.team_members (user_id) where left_at is null;

create table loopbook.team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  token text not null unique,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null default now() + interval '7 days',
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on loopbook.team_invites (team_id, expires_at desc);

create table loopbook.products (
  id uuid primary key,
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index on loopbook.products (team_id);

create table loopbook.modules (
  id uuid primary key,
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  product_id uuid not null references loopbook.products(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on loopbook.modules (product_id);

create table loopbook.robots (
  id uuid primary key,
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  product_id uuid not null references loopbook.products(id) on delete cascade,
  number int not null check (number > 0),
  name text,
  status text not null default 'active' check (status in ('active','parked')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (product_id, number)
);

create table loopbook.versions (
  id uuid primary key,
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  product_id uuid not null references loopbook.products(id) on delete cascade,
  robot_id uuid not null references loopbook.robots(id) on delete cascade,
  major int not null,
  minor int not null,
  status text not null default 'open' check (status in ('open','settled')),
  note text,
  started_by uuid references auth.users(id),
  started_at timestamptz not null default now(),
  settled_by uuid references auth.users(id),
  settled_at timestamptz,
  unique (robot_id, minor)
);
create unique index versions_one_open_per_robot on loopbook.versions (robot_id) where status = 'open';

create table loopbook.bugs (
  id uuid primary key,
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  product_id uuid not null references loopbook.products(id) on delete cascade,
  robot_id uuid not null references loopbook.robots(id) on delete cascade,
  version_id uuid not null references loopbook.versions(id) on delete cascade,
  title text not null,
  module_ids uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open','fixed')),
  opened_by uuid references auth.users(id),
  opened_at timestamptz not null default now(),
  fixed_by uuid references auth.users(id),
  fixed_at timestamptz,
  fixed_in_version_id uuid references loopbook.versions(id) on delete set null
);
create index on loopbook.bugs (product_id);

create table loopbook.logs (
  id uuid primary key,          -- made on the phone → a retried save never duplicates
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  product_id uuid not null references loopbook.products(id) on delete cascade,
  robot_id uuid not null references loopbook.robots(id) on delete cascade,
  version_id uuid not null references loopbook.versions(id) on delete cascade,
  bug_id uuid references loopbook.bugs(id) on delete set null,
  author_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('note','bug_open','fixing','not_fixed','fixed')),
  edp_stage text not null check (edp_stage in ('identify','brainstorm','select','build','test','improve')),
  module_ids uuid[] not null default '{}',
  body text not null default '',
  created_at timestamptz not null default now()
);
create index on loopbook.logs (product_id, created_at desc);

create table loopbook.log_media (
  id uuid primary key,
  team_id uuid not null references loopbook.teams(id) on delete cascade,
  log_id uuid not null references loopbook.logs(id) on delete cascade,
  kind text not null check (kind in ('photo','audio')),
  storage_path text not null,
  mime text not null,
  bytes int not null default 0,
  duration_sec int,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on loopbook.log_media (log_id);

do $$
declare t text;
begin
  foreach t in array array['profiles','teams','team_members','team_invites','products','modules',
                           'robots','versions','bugs','logs','log_media'] loop
    execute format('alter table loopbook.%I enable row level security', t);
    execute format('revoke all on loopbook.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- EDP stage of bug logs comes from the kind — one definition (lib/edp.ts KIND_STAGE mirrors it)
create or replace function loopbook.kind_stage(p_kind text, p_stage text)
returns text language sql immutable as $$
  select case p_kind
    when 'bug_open' then 'identify' when 'fixing' then 'build'
    when 'not_fixed' then 'test' when 'fixed' then 'test'
    else coalesce(p_stage, 'build') end
$$;

-- ── helpers ────────────────────────────────────────────────────────────────
create or replace function loopbook.uid()
returns uuid language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return auth.uid();
end $$;

create or replace function loopbook.is_member(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from loopbook.team_members
                 where team_id = p_team and user_id = auth.uid() and left_at is null)
$$;

create or replace function loopbook.assert_member(p_team uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_team is null or not loopbook.is_member(p_team) then
    raise exception 'not a member of this team' using errcode = '42501';
  end if;
end $$;

-- team of any row the client names (product / robot / module / bug / log / media)
create or replace function loopbook.team_of(p_table text, p_id uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare t uuid;
begin
  execute format('select team_id from loopbook.%I where id = $1', p_table) into t using p_id;
  perform loopbook.assert_member(t);
  return t;
end $$;

-- storage policy helper: first path segment must be a team the caller belongs to
create or replace function public.lb_can_media(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare seg text := split_part(p_name, '/', 1);
begin
  if seg !~ '^[0-9a-f-]{36}$' then return false; end if;
  return loopbook.is_member(seg::uuid);
end $$;

-- ── read: everything of my teams in one round-trip (pilot scale) ────────────
create or replace function public.lb_get_state()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := loopbook.uid();
  my_teams uuid[];
  t uuid;
begin
  -- profile row on first visit (name/avatar from the Google account)
  insert into loopbook.profiles (id, display_name, avatar_url)
  select u.id,
         coalesce(u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
         u.raw_user_meta_data->>'avatar_url'
  from auth.users u where u.id = me
  on conflict (id) do nothing;

  select coalesce(array_agg(team_id), '{}') into my_teams
  from loopbook.team_members where user_id = me and left_at is null;

  -- every team keeps one valid invite token (7 days) so the QR always works
  foreach t in array my_teams loop
    if not exists (select 1 from loopbook.team_invites
                   where team_id = t and revoked_at is null and expires_at > now() + interval '1 day') then
      insert into loopbook.team_invites (team_id, token, created_by)
      values (t, encode(extensions.gen_random_bytes(9), 'base64'), me);
    end if;
  end loop;
  update loopbook.team_invites set token = translate(token, '+/=', '-_')
  where team_id = any(my_teams) and token ~ '[+/=]';

  return jsonb_build_object(
    'me', (select jsonb_build_object('id', p.id, 'name', p.display_name, 'avatarUrl', p.avatar_url,
                  'theme', p.theme, 'termsVersion', p.terms_version, 'termsAt', p.terms_at)
           from loopbook.profiles p where p.id = me),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'avatarUrl', p.avatar_url))
      from loopbook.profiles p
      where p.id = me or p.id in (select user_id from loopbook.team_members where team_id = any(my_teams))
    ), '[]'),
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', tm.id, 'name', tm.name, 'tone', tm.tone, 'logoPath', tm.logo_path,
        'inviteToken', (select i.token from loopbook.team_invites i
                        where i.team_id = tm.id and i.revoked_at is null and i.expires_at > now()
                        order by i.expires_at desc limit 1),
        'memberIds', (select coalesce(jsonb_agg(m.user_id order by m.joined_at), '[]')
                      from loopbook.team_members m where m.team_id = tm.id and m.left_at is null)
      ) order by tm.created_at)
      from loopbook.teams tm where tm.id = any(my_teams)
    ), '[]'),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'teamId', team_id, 'name', name) order by created_at)
      from loopbook.products where team_id = any(my_teams) and archived_at is null
    ), '[]'),
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'productId', product_id, 'name', name) order by sort, created_at)
      from loopbook.modules where team_id = any(my_teams)
    ), '[]'),
    'robots', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'productId', product_id, 'number', number, 'name', name,
                                          'status', status, 'createdAt', created_at))
      from loopbook.robots where team_id = any(my_teams)
    ), '[]'),
    'versions', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'productId', product_id, 'robotId', robot_id,
                                          'major', major, 'minor', minor, 'status', status, 'note', note,
                                          'startedAt', started_at, 'settledAt', settled_at))
      from loopbook.versions where team_id = any(my_teams)
    ), '[]'),
    'bugs', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'productId', product_id, 'robotId', robot_id,
                                          'versionId', version_id, 'title', title, 'moduleIds', to_jsonb(module_ids),
                                          'status', status, 'openedAt', opened_at, 'fixedAt', fixed_at,
                                          'fixedInVersionId', fixed_in_version_id))
      from loopbook.bugs where team_id = any(my_teams)
    ), '[]'),
    'logs', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'productId', l.product_id, 'robotId', l.robot_id,
                                          'versionId', l.version_id, 'bugId', l.bug_id, 'authorId', l.author_id,
                                          'kind', l.kind, 'stage', l.edp_stage, 'moduleIds', to_jsonb(l.module_ids),
                                          'body', l.body, 'createdAt', l.created_at,
                                          'media', (select coalesce(jsonb_agg(jsonb_build_object(
                                                      'id', m.id, 'kind', m.kind, 'path', m.storage_path, 'mime', m.mime,
                                                      'bytes', m.bytes, 'durationSec', m.duration_sec) order by m.sort, m.created_at), '[]')
                                                    from loopbook.log_media m where m.log_id = l.id)))
      from loopbook.logs l where l.team_id = any(my_teams)
    ), '[]')
  );
end $$;

-- ── profile ────────────────────────────────────────────────────────────────
create or replace function public.lb_accept_terms(p_version text, p_guardian_ack boolean, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update loopbook.profiles
     set terms_version = p_version, terms_at = now(), guardian_ack = coalesce(p_guardian_ack, false),
         display_name = coalesce(nullif(trim(p_name), ''), display_name)
   where id = loopbook.uid();
end $$;

create or replace function public.lb_set_theme(p_theme text)
returns void language sql security definer set search_path = '' as $$
  update loopbook.profiles set theme = left(p_theme, 20) where id = loopbook.uid()
$$;

create or replace function public.lb_rename_me(p_name text)
returns void language sql security definer set search_path = '' as $$
  update loopbook.profiles set display_name = left(trim(p_name), 40)
  where id = loopbook.uid() and length(trim(p_name)) > 0
$$;

-- ── teams ──────────────────────────────────────────────────────────────────
create or replace function public.lb_create_team(p_id uuid, p_name text, p_tone text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := loopbook.uid();
begin
  insert into loopbook.teams (id, name, tone, created_by) values (p_id, trim(p_name), coalesce(p_tone, 'bg-stage-build'), me)
  on conflict (id) do nothing;
  insert into loopbook.team_members (team_id, user_id) values (p_id, me) on conflict do nothing;
end $$;

create or replace function public.lb_update_team(p_id uuid, p_name text, p_logo_path text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform loopbook.assert_member(p_id);
  if p_logo_path is not null and split_part(p_logo_path, '/', 1) <> p_id::text then
    raise exception 'logo must be stored under the team folder';
  end if;
  update loopbook.teams
     set name = coalesce(nullif(trim(p_name), ''), name),
         logo_path = coalesce(p_logo_path, logo_path)
   where id = p_id;
end $$;

-- invite preview for someone who is not in the team yet (join page)
create or replace function public.lb_invite_preview(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t uuid;
begin
  perform loopbook.uid();
  select team_id into t from loopbook.team_invites
   where token = p_token and revoked_at is null and expires_at > now();
  if t is null then return null; end if;
  return (select jsonb_build_object(
    'id', tm.id, 'name', tm.name, 'tone', tm.tone, 'logoPath', tm.logo_path,
    'memberCount', (select count(*) from loopbook.team_members m where m.team_id = tm.id and m.left_at is null),
    'memberNames', (select coalesce(jsonb_agg(p.display_name), '[]') from loopbook.team_members m
                    join loopbook.profiles p on p.id = m.user_id where m.team_id = tm.id and m.left_at is null),
    'already', loopbook.is_member(tm.id))
    from loopbook.teams tm where tm.id = t);
end $$;

create or replace function public.lb_join(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := loopbook.uid(); t uuid;
begin
  select team_id into t from loopbook.team_invites
   where token = p_token and revoked_at is null and expires_at > now();
  if t is null then raise exception 'invite expired or revoked' using errcode = 'P0002'; end if;
  insert into loopbook.team_members (team_id, user_id) values (t, me)
  on conflict (team_id, user_id) do update set left_at = null, removed_by = null, joined_at = now()
    where loopbook.team_members.left_at is not null;
  return t;
end $$;

create or replace function public.lb_leave(p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform loopbook.assert_member(p_team);
  update loopbook.team_members set left_at = now() where team_id = p_team and user_id = auth.uid();
end $$;

create or replace function public.lb_new_invite(p_team uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare tok text := translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', '-_');
begin
  perform loopbook.assert_member(p_team);
  update loopbook.team_invites set revoked_at = now() where team_id = p_team and revoked_at is null;
  insert into loopbook.team_invites (team_id, token, created_by) values (p_team, tok, auth.uid());
  return tok;
end $$;

-- ── products / modules ─────────────────────────────────────────────────────
-- product + modules + หุ่น 1 + v1.0 open, all ids made on the phone
create or replace function public.lb_create_product(p_id uuid, p_team uuid, p_name text, p_modules jsonb,
                                                    p_robot_id uuid, p_version_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := loopbook.uid();
begin
  perform loopbook.assert_member(p_team);
  if exists (select 1 from loopbook.products where id = p_id) then return; end if;
  insert into loopbook.products (id, team_id, name, created_by) values (p_id, p_team, trim(p_name), me);
  insert into loopbook.modules (id, team_id, product_id, name, sort)
  select (m->>'id')::uuid, p_team, p_id, trim(m->>'name'), ord::int
  from jsonb_array_elements(coalesce(p_modules, '[]')) with ordinality as x(m, ord);
  insert into loopbook.robots (id, team_id, product_id, number, created_by) values (p_robot_id, p_team, p_id, 1, me);
  insert into loopbook.versions (id, team_id, product_id, robot_id, major, minor, started_by)
  values (p_version_id, p_team, p_id, p_robot_id, 1, 0, me);
end $$;

create or replace function public.lb_add_module(p_id uuid, p_product uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare t uuid := loopbook.team_of('products', p_product);
begin
  insert into loopbook.modules (id, team_id, product_id, name, sort)
  values (p_id, t, p_product, trim(p_name),
          (select coalesce(max(sort), 0) + 1 from loopbook.modules where product_id = p_product))
  on conflict (id) do nothing;
end $$;

create or replace function public.lb_rename_module(p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform loopbook.team_of('modules', p_id);
  update loopbook.modules set name = trim(p_name) where id = p_id;
end $$;

-- logs and bugs stay; the tag is dropped, or moved to another part (no duplicates)
create or replace function public.lb_delete_module(p_id uuid, p_move_to uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t uuid := loopbook.team_of('modules', p_id);
begin
  if p_move_to is not null and loopbook.team_of('modules', p_move_to) <> t then
    raise exception 'other team';
  end if;
  update loopbook.logs set module_ids = (
    select coalesce(array_agg(distinct x), '{}') from unnest(array_remove(module_ids, p_id) ||
      case when p_move_to is null then '{}'::uuid[] else array[p_move_to] end) x)
  where team_id = t and p_id = any(module_ids);
  update loopbook.bugs set module_ids = (
    select coalesce(array_agg(distinct x), '{}') from unnest(array_remove(module_ids, p_id) ||
      case when p_move_to is null then '{}'::uuid[] else array[p_move_to] end) x)
  where team_id = t and p_id = any(module_ids);
  delete from loopbook.modules where id = p_id;
end $$;

-- ── robots / versions ──────────────────────────────────────────────────────
create or replace function public.lb_new_robot(p_id uuid, p_product uuid, p_name text, p_version_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t uuid := loopbook.team_of('products', p_product); n int;
begin
  if exists (select 1 from loopbook.robots where id = p_id) then return; end if;
  perform 1 from loopbook.products where id = p_product for update;  -- serialise numbering
  select coalesce(max(number), 0) + 1 into n from loopbook.robots where product_id = p_product;
  insert into loopbook.robots (id, team_id, product_id, number, name, created_by)
  values (p_id, t, p_product, n, nullif(trim(p_name), ''), auth.uid());
  insert into loopbook.versions (id, team_id, product_id, robot_id, major, minor, started_by)
  values (p_version_id, t, p_product, p_id, n, 0, auth.uid());
end $$;

create or replace function public.lb_rename_robot(p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform loopbook.team_of('robots', p_id);
  update loopbook.robots set name = nullif(trim(p_name), '') where id = p_id;
end $$;

create or replace function public.lb_set_robot_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare pr uuid;
begin
  perform loopbook.team_of('robots', p_id);
  select product_id into pr from loopbook.robots where id = p_id;
  if p_status = 'parked' and not exists (
       select 1 from loopbook.robots where product_id = pr and status = 'active' and id <> p_id) then
    raise exception 'at least one robot must stay active';
  end if;
  update loopbook.robots set status = p_status where id = p_id;
end $$;

-- "อยู่ตัวแล้ว" → that robot's open version settles, next minor opens (atomic)
create or replace function public.lb_settle(p_robot uuid, p_note text, p_new_version_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t uuid := loopbook.team_of('robots', p_robot); cur loopbook.versions;
begin
  if exists (select 1 from loopbook.versions where id = p_new_version_id) then return; end if;
  select * into cur from loopbook.versions where robot_id = p_robot and status = 'open' for update;
  update loopbook.versions set status = 'settled', settled_at = now(), settled_by = auth.uid(),
         note = coalesce(nullif(trim(p_note), ''), note)
   where id = cur.id;
  insert into loopbook.versions (id, team_id, product_id, robot_id, major, minor, started_by)
  values (p_new_version_id, t, cur.product_id, p_robot, cur.major,
          (select max(minor) + 1 from loopbook.versions where robot_id = p_robot), auth.uid());
end $$;

-- only while the new version has no logs (fixes a wrong press — no roles to guard it)
create or replace function public.lb_undo_settle(p_robot uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare cur uuid; prev uuid;
begin
  perform loopbook.team_of('robots', p_robot);
  select id into cur from loopbook.versions where robot_id = p_robot and status = 'open';
  if exists (select 1 from loopbook.logs where version_id = cur) then return; end if;
  select id into prev from loopbook.versions where robot_id = p_robot and id <> cur order by minor desc limit 1;
  if prev is null then return; end if;
  update loopbook.bugs set fixed_in_version_id = prev where fixed_in_version_id = cur;
  delete from loopbook.versions where id = cur;
  update loopbook.versions set status = 'open', settled_at = null, settled_by = null where id = prev;
end $$;

-- ── logs / bugs / media ────────────────────────────────────────────────────
-- one writer: log (+ open bug on bug_open, + close bug on fixed, + reopen on fixing/not_fixed)
create or replace function public.lb_add_log(p_id uuid, p_robot uuid, p_kind text, p_stage text,
                                             p_module_ids uuid[], p_body text, p_bug_id uuid,
                                             p_title text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t uuid := loopbook.team_of('robots', p_robot);
  r loopbook.robots;
  v uuid;
  bug uuid := p_bug_id;
  at_ts timestamptz := least(coalesce(p_at, now()), now());
begin
  if exists (select 1 from loopbook.logs where id = p_id) then return; end if;  -- retry-safe
  select * into r from loopbook.robots where id = p_robot;
  select id into v from loopbook.versions where robot_id = p_robot and status = 'open';
  if p_kind = 'bug_open' then
    if bug is null then raise exception 'bug id required'; end if;
    insert into loopbook.bugs (id, team_id, product_id, robot_id, version_id, title, module_ids, opened_by, opened_at)
    values (bug, t, r.product_id, p_robot, v,
            coalesce(nullif(trim(p_title), ''), 'บั๊ก ' || to_char(at_ts at time zone 'Asia/Bangkok', 'DD/MM')),
            coalesce(p_module_ids, '{}'), auth.uid(), at_ts);
  elsif bug is not null then
    if (select team_id from loopbook.bugs where id = bug) is distinct from t then raise exception 'bug of another team'; end if;
    if p_kind = 'fixed' then
      update loopbook.bugs set status = 'fixed', fixed_at = at_ts, fixed_by = auth.uid(), fixed_in_version_id = v where id = bug;
    elsif p_kind in ('fixing','not_fixed') then
      update loopbook.bugs set status = 'open', fixed_at = null, fixed_by = null, fixed_in_version_id = null where id = bug;
    end if;
  end if;
  insert into loopbook.logs (id, team_id, product_id, robot_id, version_id, bug_id, author_id, kind, edp_stage,
                             module_ids, body, created_at)
  values (p_id, t, r.product_id, p_robot, v, bug, auth.uid(), p_kind, loopbook.kind_stage(p_kind, p_stage),
          coalesce(p_module_ids, '{}'), coalesce(trim(p_body), ''), at_ts);
end $$;

-- after the file is in storage (path must sit under the log's team)
create or replace function public.lb_add_media(p_id uuid, p_log uuid, p_kind text, p_path text, p_mime text,
                                               p_bytes int, p_duration int, p_sort int)
returns void language plpgsql security definer set search_path = '' as $$
declare t uuid := loopbook.team_of('logs', p_log);
begin
  if split_part(p_path, '/', 1) <> t::text then raise exception 'media must be stored under the team folder'; end if;
  insert into loopbook.log_media (id, team_id, log_id, kind, storage_path, mime, bytes, duration_sec, sort)
  values (p_id, t, p_log, p_kind, p_path, p_mime, coalesce(p_bytes, 0), p_duration, coalesce(p_sort, 0))
  on conflict (id) do nothing;
end $$;

-- returns the storage paths to remove (the client deletes the files, storage RLS checks the team)
create or replace function public.lb_delete_log(p_id uuid)
returns text[] language plpgsql security definer set search_path = '' as $$
declare paths text[];
begin
  perform loopbook.team_of('logs', p_id);
  select coalesce(array_agg(storage_path), '{}') into paths from loopbook.log_media where log_id = p_id;
  delete from loopbook.logs where id = p_id;
  return paths;
end $$;

create or replace function public.lb_delete_media(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare p text;
begin
  perform loopbook.team_of('log_media', p_id);
  delete from loopbook.log_media where id = p_id returning storage_path into p;
  return p;
end $$;

-- ── grants: lb_* for signed-in users only ──────────────────────────────────
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'lb\_%'
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'loopbook'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- ── storage ────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('loopbook-media', 'loopbook-media', false, 10485760,
        array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','audio/mpeg','audio/ogg','audio/aac'])
on conflict (id) do nothing;

create policy "loopbook media read" on storage.objects for select to authenticated
  using (bucket_id = 'loopbook-media' and public.lb_can_media(name));
create policy "loopbook media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'loopbook-media' and public.lb_can_media(name));
create policy "loopbook media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'loopbook-media' and public.lb_can_media(name));
