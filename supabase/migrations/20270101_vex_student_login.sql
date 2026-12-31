-- 3D builder for students (owner 1 Jan 2027): username = student code + 6-digit PIN set by the parent.
-- vex.* = service role only. Student codes run in sequence (CL0442, CL0443 …), so guesses are counted
-- per child AND per address, and counted BEFORE the PIN is checked (parallel guesses gain nothing).

create table if not exists vex.student_logins (
  student_id uuid primary key references public.students(id) on delete cascade,
  pin_hash text not null,
  -- goes up with every new PIN: older sign-ins stop working
  version int not null default 1,
  fails int not null default 0,
  locked_until timestamptz,
  set_by text,
  set_at timestamptz not null default now(),
  last_login_at timestamptz
);
alter table vex.student_logins enable row level security;
revoke all on vex.student_logins from public, anon, authenticated;
grant all on vex.student_logins to service_role;

create table if not exists vex.student_login_ips (
  ip_hash text primary key,
  fails int not null default 0,
  since timestamptz not null default now()
);
alter table vex.student_login_ips enable row level security;
revoke all on vex.student_login_ips from public, anon, authenticated;
grant all on vex.student_login_ips to service_role;

-- A saved model belongs to a member of staff (created_by) or to a student.
alter table vex.builds add column if not exists student_id uuid references public.students(id) on delete cascade;
create index if not exists builds_student_idx on vex.builds (student_id, updated_at desc) where student_id is not null;

-- Who may use it: a VEX course that runs, starts later or ended in the last 30 days, or a team of this season.
create or replace function vex.students_with_builder(p_ids uuid[])
returns setof uuid language sql stable set search_path = '' as $$
  select s.id from public.students s
  where s.id = any(p_ids) and s.is_active and (
    exists (
      select 1 from public.enrollments e
      join public.classes c on c.id = e.class_id
      join public.subjects j on j.id = c.subject_id
      where e.student_id = s.id and e.status in ('active', 'completed')
        and c.status not in ('draft', 'cancelled')
        and c.end_date >= (now() at time zone 'Asia/Bangkok')::date - 30
        and j.name ilike '%vex%')
    or exists (
      select 1 from vex.kids k join vex.teams t on t.id = k.team_id
      where k.student_id = s.id and t.season = vex.current_season()))
$$;

create or replace function vex.student_session(p_student uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'name', coalesce(nullif(s.nickname, ''), s.name), 'code', s.student_code, 'version', l.version)
  from public.students s join vex.student_logins l on l.student_id = s.id
  where s.id = p_student and exists (select 1 from vex.students_with_builder(array[p_student]))
$$;

-- Take one try. {state: 'ip' | 'locked' | 'unknown' | 'check', id, hash}
create or replace function vex.student_login_try(p_code text, p_ip text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_ip_fails int;
  v_id uuid;
  v_hash text;
begin
  delete from vex.student_login_ips where since < now() - interval '1 day';
  insert into vex.student_login_ips as i (ip_hash, fails) values (p_ip, 1)
  on conflict (ip_hash) do update set
    fails = case when i.since < now() - interval '15 minutes' then 1 else i.fails + 1 end,
    since = case when i.since < now() - interval '15 minutes' then now() else i.since end
  returning fails into v_ip_fails;
  if v_ip_fails > 40 then return jsonb_build_object('state', 'ip'); end if;

  select l.student_id into v_id from vex.student_logins l
  join public.students s on s.id = l.student_id where s.student_code = p_code;
  if v_id is null then return jsonb_build_object('state', 'unknown'); end if;

  update vex.student_logins l set
    fails = case when l.locked_until is null then l.fails + 1 else 1 end,
    locked_until = case when l.locked_until is null and l.fails + 1 >= 5 then now() + interval '15 minutes' end
  where l.student_id = v_id and (l.locked_until is null or l.locked_until <= now())
  returning l.pin_hash into v_hash;
  if v_hash is null then return jsonb_build_object('state', 'locked'); end if;
  return jsonb_build_object('state', 'check', 'id', v_id, 'hash', v_hash);
end $$;

-- The PIN was right: give the try back.
create or replace function vex.student_login_ok(p_student uuid, p_ip text)
returns void language sql set search_path = '' as $$
  update vex.student_logins set fails = 0, locked_until = null, last_login_at = now() where student_id = p_student;
  update vex.student_login_ips set fails = greatest(fails - 1, 0) where ip_hash = p_ip;
$$;

create or replace function vex.student_pin_set(p_student uuid, p_hash text, p_by text)
returns void language sql set search_path = '' as $$
  insert into vex.student_logins as l (student_id, pin_hash, set_by) values (p_student, p_hash, p_by)
  on conflict (student_id) do update set
    pin_hash = excluded.pin_hash, set_by = excluded.set_by, set_at = now(),
    version = l.version + 1, fails = 0, locked_until = null
$$;

-- Postgres lets everybody run a new function: only the server may.
revoke execute on function
  vex.students_with_builder(uuid[]), vex.student_session(uuid), vex.student_login_try(text, text),
  vex.student_login_ok(uuid, text), vex.student_pin_set(uuid, text, text)
from public, anon, authenticated;
grant execute on function
  vex.students_with_builder(uuid[]), vex.student_session(uuid), vex.student_login_try(text, text),
  vex.student_login_ok(uuid, text), vex.student_pin_set(uuid, text, text)
to service_role;
