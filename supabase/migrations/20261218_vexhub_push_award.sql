-- VEX Hub push: also remember award notifications (kind 'award'; match_id = award id)
-- so a device gets each "team won an award" push once.
alter table public.vexhub_push_sent drop constraint if exists vexhub_push_sent_kind_check;
alter table public.vexhub_push_sent
  add constraint vexhub_push_sent_kind_check check (kind in ('result', 'next', 'award'));
