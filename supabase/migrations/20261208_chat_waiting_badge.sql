-- App-icon number = 1:1 chat rooms waiting for OUR reply (owner 8 Dec 2026; aoocommerce
-- get_chat_waiting_by_company pattern). Waiting = last message in the room is inbound, from the
-- last p_days days, and needs a reply (chat_message_needs_reply: closing words / stickers don't).
-- Failed outbound sends don't count as a reply. LINE groups excluded.
-- Callers: lib/push/badge.ts (server push + bell re-sync). Re-runnable.

create or replace function public.count_chat_waiting(p_days int default 3)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from chat_conversations c
  join chat_contacts ct on ct.id = c.contact_id
  cross join lateral (
    select m.direction, m.message_type, m.content
    from chat_messages m
    where m.conversation_id = c.id
      and (m.direction = 'inbound' or m.status is distinct from 'failed')
    order by m.created_at desc
    limit 1
  ) last_msg
  where c.last_message_at >= now() - make_interval(days => p_days)
    and coalesce(ct.is_group, false) = false
    and last_msg.direction = 'inbound'
    and public.chat_message_needs_reply(last_msg.message_type, last_msg.content)
    and (auth.role() = 'service_role' or public.is_staff());
$$;

revoke execute on function public.count_chat_waiting(int) from public, anon;
grant execute on function public.count_chat_waiting(int) to authenticated, service_role;
