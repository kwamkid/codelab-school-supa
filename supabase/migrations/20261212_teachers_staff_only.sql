-- teachers rows (bank account, hourly rate, phone, email, LINE id) were readable with the
-- public anon key through policy teachers_select_public and the two avatar RPCs.
-- Nothing outside the admin app reads teachers from the browser (the LIFF trial form
-- skips the session step, so it never loads teachers) → staff only.
drop policy if exists teachers_select_public on public.teachers;

-- get_active_teachers_with_avatar
CREATE OR REPLACE FUNCTION public.get_active_teachers_with_avatar()
 RETURNS TABLE(id uuid, name text, name_en text, nickname text, email text, phone text, specialties text[], available_branches uuid[], profile_image text, hourly_rate numeric, bank_name text, bank_account_number text, bank_account_name text, is_active boolean, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
select public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  SELECT
    t.id, t.name, t.name_en, t.nickname, t.email, t.phone,
    t.specialties, t.available_branches,
    COALESCE(
      NULLIF(t.profile_image, ''),
      au_u.avatar_url
    ) AS profile_image,
    t.hourly_rate, t.bank_name, t.bank_account_number, t.bank_account_name,
    t.is_active, t.created_at, t.updated_at
  FROM teachers t
  LEFT JOIN LATERAL (
    -- one linked admin_user → its Google avatar (join auth.users by email)
    SELECT COALESCE(
             u.raw_user_meta_data->>'avatar_url',
             u.raw_user_meta_data->>'picture'
           ) AS avatar_url
    FROM admin_users au
    LEFT JOIN auth.users u ON lower(u.email) = lower(au.email)
    WHERE au.teacher_id = t.id
      AND COALESCE(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') IS NOT NULL
    LIMIT 1
  ) au_u ON true
  WHERE t.is_active = true
  ORDER BY t.name ASC;
$function$;

-- get_teacher_with_avatar
CREATE OR REPLACE FUNCTION public.get_teacher_with_avatar(p_id uuid)
 RETURNS TABLE(id uuid, name text, name_en text, nickname text, email text, phone text, specialties text[], available_branches uuid[], profile_image text, hourly_rate numeric, bank_name text, bank_account_number text, bank_account_name text, is_active boolean, created_at timestamp with time zone, updated_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
select public.assert_staff();  -- staff only (20261212_staff_rpc_guard)
  select
    t.id, t.name, t.name_en, t.nickname, t.email, t.phone,
    t.specialties, t.available_branches,
    coalesce(nullif(t.profile_image, ''), au_u.avatar_url) as profile_image,
    t.hourly_rate, t.bank_name, t.bank_account_number, t.bank_account_name,
    t.is_active, t.created_at, t.updated_at
  from teachers t
  left join lateral (
    select coalesce(
             u.raw_user_meta_data->>'avatar_url',
             u.raw_user_meta_data->>'picture'
           ) as avatar_url
    from admin_users au
    left join auth.users u on lower(u.email) = lower(au.email)
    where au.teacher_id = t.id
      and coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') is not null
    limit 1
  ) au_u on true
  where t.id = p_id;
$function$;


do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('get_active_teachers_with_avatar','get_teacher_with_avatar')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
