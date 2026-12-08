-- Teacher home shows 7 days (today big, next 6 compact). One round-trip:
-- reuses get_teacher_daily_schedule per day so both views share one definition
-- (substitute-aware, makeup + trial included).
create or replace function public.get_teacher_schedule_range(
  p_teacher_id uuid,
  p_from date,
  p_days int default 7,
  p_branch_id uuid default null
)
returns jsonb
language sql
security definer
set search_path to 'public'
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'date', d::date,
    'items', coalesce(public.get_teacher_daily_schedule(p_teacher_id, d::date, p_branch_id), '[]'::jsonb)
  ) order by d), '[]'::jsonb)
  from generate_series(p_from, p_from + (least(greatest(p_days, 1), 14) - 1), interval '1 day') d
$$;

grant execute on function public.get_teacher_schedule_range(uuid, date, int, uuid) to authenticated;
