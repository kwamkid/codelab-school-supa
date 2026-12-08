// lib/push/badge.ts — the ONE definition of the number on the installed app's icon.
// Used by the server (sent with every push → sw.js sets it) and by the bell (re-sync when read).
//
// Number = 1:1 chat rooms waiting for OUR reply (last message inbound, within BADGE_CHAT_DAYS,
// needs a reply — SQL count_chat_waiting, migration 20261208_chat_waiting_badge) + this login's
// unread bell rows. Rooms, not messages (~24k old unread messages = noise); "not replied" rather
// than "not opened" so reading a chat without answering keeps it counted (aoocommerce rule).

export const BADGE_CHAT_DAYS = 3

/** Works with the service client (server) or the staff browser client (RLS: staff can read). */
export async function countBadgeChats(supabase: any): Promise<number> {
  const { data, error: rpcError } = await supabase.rpc('count_chat_waiting', { p_days: BADGE_CHAT_DAYS })
  if (!rpcError && typeof data === 'number') return data
  // RPC not deployed yet → previous rule (rooms with unread messages)
  const since = new Date(Date.now() - BADGE_CHAT_DAYS * 86_400_000).toISOString()
  const { count, error } = await supabase
    .from('chat_conversations')
    .select('id, chat_contacts!inner(is_group)', { count: 'exact', head: true })
    .gt('unread_count', 0)
    .gte('last_message_at', since)
    .not('chat_contacts.is_group', 'is', true)
  if (error) throw error
  return count || 0
}
