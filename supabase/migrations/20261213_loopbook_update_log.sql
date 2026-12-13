-- LoopBook: edit a log after saving (text, parts, EDP stage, time). Media is added/removed
-- with the existing lb_add_media / lb_delete_media. A "before fix" log also renames its bug
-- (the bug title was taken from that log's text) and moves its part tags.

create or replace function public.lb_update_log(p_id uuid, p_stage text, p_module_ids uuid[], p_body text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  t uuid := loopbook.team_of('logs', p_id);
  l loopbook.logs;
begin
  select * into l from loopbook.logs where id = p_id;
  update loopbook.logs set
    edp_stage  = loopbook.kind_stage(l.kind, coalesce(p_stage, l.edp_stage)),
    module_ids = coalesce(p_module_ids, l.module_ids),
    body       = coalesce(trim(p_body), l.body),
    created_at = coalesce(least(p_at, now()), l.created_at)
  where id = p_id;
  if l.kind = 'bug_open' and l.bug_id is not null then
    update loopbook.bugs set
      title      = coalesce(nullif(trim(p_body), ''), title),
      module_ids = coalesce(p_module_ids, module_ids),
      opened_at  = coalesce(least(p_at, now()), opened_at)
    where id = l.bug_id and team_id = t;
  end if;
end $$;

revoke all on function public.lb_update_log(uuid, text, uuid[], text, timestamptz) from public, anon;
grant execute on function public.lb_update_log(uuid, text, uuid[], text, timestamptz) to authenticated, service_role;
