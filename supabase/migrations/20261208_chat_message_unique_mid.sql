-- One row per platform message (aoocommerce pattern, 8 Dec 2026).
--  • FB webhook retries had stored the same inbound message up to 8 times (Sep 2026).
--  • With message_echoes on, the page echo of our own /chat send must merge into our row, not add a "page" row
--    (insertOutboundMessage merges on 23505; the echo handler skips a mid that already exists).
-- Older copies keep their row (not deleted) but lose the id so the unique index can be built.
update public.chat_messages m
   set platform_message_id = null,
       metadata = coalesce(m.metadata, '{}'::jsonb) || jsonb_build_object('duplicate_of_mid', d.mid)
  from (
    select id, platform_message_id as mid,
           row_number() over (partition by platform_message_id order by created_at, id) as rn
      from public.chat_messages
     where coalesce(platform_message_id, '') <> ''
  ) d
 where m.id = d.id and d.rn > 1;

create unique index if not exists chat_messages_platform_message_id_key
  on public.chat_messages (platform_message_id)
  where platform_message_id is not null and platform_message_id <> '';
