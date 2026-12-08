-- Chat round 1 (7 Dec 2026)
-- 1) Quick replies can carry files (PDF etc.) next to images
-- 2) "รอคำตอบจากผู้ปกครอง" — per-conversation checklist of things we asked and
--    are waiting on, with history. A trigger keeps an open count on
--    chat_conversations so the list badge rides the existing realtime feed.

alter table public.chat_quick_replies
  add column if not exists files jsonb not null default '[]'::jsonb; -- [{url,name,size}]

create table if not exists public.chat_pending_items (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  topic text not null check (length(btrim(topic)) > 0),
  due_date date,
  status text not null default 'open' check (status in ('open','done','cancelled')),
  source_message_id uuid references public.chat_messages(id) on delete set null,
  created_by uuid references public.admin_users(id) on delete set null,
  created_by_name text,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.admin_users(id) on delete set null,
  closed_by_name text,
  close_note text
);

create index if not exists idx_chat_pending_conv on public.chat_pending_items (conversation_id, created_at desc);
create index if not exists idx_chat_pending_open on public.chat_pending_items (created_at) where status = 'open';

alter table public.chat_pending_items enable row level security;
drop policy if exists "authenticated_select" on public.chat_pending_items;
create policy "authenticated_select" on public.chat_pending_items
  for select to authenticated using ((select public.is_staff()));
drop policy if exists "service_role_all" on public.chat_pending_items;
create policy "service_role_all" on public.chat_pending_items
  to service_role using (true) with check (true);

alter table public.chat_conversations
  add column if not exists open_pending_count integer not null default 0,
  add column if not exists oldest_pending_at timestamptz;

create or replace function public.chat_pending_refresh(p_conversation_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.chat_conversations c
     set open_pending_count = s.cnt,
         oldest_pending_at  = s.oldest
    from (
      select count(*)::int as cnt, min(created_at) as oldest
        from public.chat_pending_items
       where conversation_id = p_conversation_id and status = 'open'
    ) s
   where c.id = p_conversation_id
     and (c.open_pending_count is distinct from s.cnt or c.oldest_pending_at is distinct from s.oldest);
$$;

create or replace function public.chat_pending_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.chat_pending_refresh(old.conversation_id);
    return old;
  end if;
  perform public.chat_pending_refresh(new.conversation_id);
  if tg_op = 'UPDATE' and old.conversation_id <> new.conversation_id then
    perform public.chat_pending_refresh(old.conversation_id);
  end if;
  return new;
end $$;

drop trigger if exists chat_pending_items_count on public.chat_pending_items;
create trigger chat_pending_items_count
  after insert or update or delete on public.chat_pending_items
  for each row execute function public.chat_pending_trg();
