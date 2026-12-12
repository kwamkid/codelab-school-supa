-- LoopBook: per-user UI language, set from the menu flag toggle. Any 2-letter code: the list of
-- languages lives in the app (lib/i18n/langs.ts), so adding one (e.g. zh) needs no migration.
alter table loopbook.profiles add column if not exists lang text not null default 'th';
alter table loopbook.profiles drop constraint if exists profiles_lang_check;
alter table loopbook.profiles add constraint profiles_lang_check check (lang ~ '^[a-z]{2}$');

create or replace function public.lb_set_lang(p_lang text)
 returns void
 language sql
 security definer
 set search_path to ''
as $function$
  update loopbook.profiles set lang = case when p_lang ~ '^[a-z]{2}$' then p_lang else 'th' end where id = loopbook.uid()
$function$;
revoke execute on function public.lb_set_lang(text) from public, anon;
grant execute on function public.lb_set_lang(text) to authenticated;

-- lb_get_state: me.lang
CREATE OR REPLACE FUNCTION public.lb_get_state()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
                  'theme', p.theme, 'lang', p.lang, 'termsVersion', p.terms_version, 'termsAt', p.terms_at)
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
end $function$;
