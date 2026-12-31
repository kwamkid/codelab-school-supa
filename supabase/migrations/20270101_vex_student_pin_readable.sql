-- PINs of the students' 3D builder are made by us (owner 1 Jan 2027): 6 random letters + digits, shown to the
-- parent in the app → kept readable (service role only; it opens nothing but the 3D builder).
-- pin_hash stays for the version of the app that is live until the next deploy; drop it later.
alter table vex.student_logins add column if not exists pin text;
alter table vex.student_logins alter column pin_hash drop not null;

-- The PIN of each child; a child without one gets the PIN offered. p_renew: replace it (older sign-ins end).
create or replace function vex.student_pins(p_ids uuid[], p_pins text[], p_by text, p_renew boolean default false)
returns table (student_id uuid, pin text) language plpgsql set search_path = '' as $$
#variable_conflict use_column
begin
  insert into vex.student_logins as l (student_id, pin, set_by)
  select o.id, o.pin, p_by from unnest(p_ids, p_pins) as o(id, pin)
  on conflict (student_id) do update set
    pin = excluded.pin, pin_hash = null, set_by = excluded.set_by, set_at = now(),
    version = l.version + 1, fails = 0, locked_until = null
  where p_renew or l.pin is null;
  return query select l.student_id, l.pin from vex.student_logins l where l.student_id = any(p_ids);
end $$;
revoke execute on function vex.student_pins(uuid[], text[], text, boolean) from public, anon, authenticated;
grant execute on function vex.student_pins(uuid[], text[], text, boolean) to service_role;

-- Same as before, the answer also carries the readable PIN.
create or replace function vex.student_login_try(p_code text, p_ip text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_ip_fails int;
  v_id uuid;
  v_row vex.student_logins;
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
  returning l.* into v_row;
  if v_row.student_id is null then return jsonb_build_object('state', 'locked'); end if;
  return jsonb_build_object('state', 'check', 'id', v_id, 'hash', v_row.pin_hash, 'pin', v_row.pin);
end $$;
