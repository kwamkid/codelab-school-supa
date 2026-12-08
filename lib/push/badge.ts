// lib/push/badge.ts — the ONE definition of the number on the installed app's icon.
// Used by the server (sent with every push → sw.js sets it) and by the bell (re-sync when read).
//
// Number = 1:1 chat rooms waiting (unread, last message within BADGE_CHAT_DAYS, LINE groups
// excluded) + this login's unread bell rows. Rooms, not messages: the inbox holds ~24k old
// unread messages from before the team answered in /chat (Dec 2026), a message total is noise.

export const BADGE_CHAT_DAYS = 3

/** Works with the service client (server) or the staff browser client (RLS: staff can read). */
export async function countBadgeChats(supabase: any): Promise<number> {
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
