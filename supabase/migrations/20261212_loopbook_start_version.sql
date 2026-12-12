-- LoopBook: a team that starts using the app mid-season sets the robot's starting version (e.g. v3.2).
-- Allowed only while the robot has just its first version (nothing settled yet), so numbers never clash.
create or replace function public.lb_set_start_version(p_robot uuid, p_major int, p_minor int)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform loopbook.team_of('robots', p_robot);
  if p_major < 1 or p_major > 99 or p_minor < 0 or p_minor > 99 then raise exception 'bad version'; end if;
  if (select count(*) from loopbook.versions where robot_id = p_robot) <> 1 then
    raise exception 'start version can only change before the first settle';
  end if;
  update loopbook.versions set major = p_major, minor = p_minor where robot_id = p_robot and status = 'open';
end $function$;
revoke execute on function public.lb_set_start_version(uuid, int, int) from public, anon;
grant execute on function public.lb_set_start_version(uuid, int, int) to authenticated;
