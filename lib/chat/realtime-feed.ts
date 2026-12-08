// lib/chat/realtime-feed.ts — ONE realtime channel for all chat screens (like aoo's
// CompanyRealtimeProvider). The chat page and the sidebar unread badge both listen here
// instead of opening their own channels; the channel opens on the first listener and
// closes after the last one leaves.
//
// It carries every room's message rows (not only the open room), so switching rooms never
// re-subscribes (no gap while a new channel joins) and rooms kept in the chat store stay
// current while they are not on screen.

import type { RealtimeChannel } from '@supabase/supabase-js';
import { getClient } from '@/lib/supabase/client';

export type FeedEvent = 'INSERT' | 'UPDATE';
type Row = Record<string, any>;

export interface ChatFeedListener {
  /** a chat_messages row was inserted / updated (any room) */
  onMessage?: (row: Row, event: FeedEvent) => void;
  /** a chat_conversations row was inserted / updated — full new row (unread, last message, pending …) */
  onConversation?: (row: Row, event: FeedEvent) => void;
}

/** window event fired when the channel comes back after a drop — listeners must re-fetch (see useChatResync) */
export const CHAT_RESYNC_EVENT = 'chat-realtime-resync';

const listeners = new Set<ChatFeedListener>();
let channel: RealtimeChannel | null = null;

function open() {
  const supabase = getClient();
  let broken = false;
  channel = supabase
    .channel('chat-feed')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' },
      (p) => listeners.forEach(l => l.onMessage?.(p.new as Row, 'INSERT')))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages' },
      (p) => listeners.forEach(l => l.onMessage?.(p.new as Row, 'UPDATE')))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_conversations' },
      (p) => listeners.forEach(l => l.onConversation?.(p.new as Row, 'INSERT')))
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_conversations' },
      (p) => listeners.forEach(l => l.onConversation?.(p.new as Row, 'UPDATE')))
    .subscribe((status) => {
      // postgres_changes does not replay what happened while the socket was down
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        broken = true;
      } else if (status === 'SUBSCRIBED' && broken) {
        broken = false;
        window.dispatchEvent(new CustomEvent(CHAT_RESYNC_EVENT, { detail: { reason: 'reconnect' } }));
      }
    });
}

/** Listen to the shared chat feed. Returns the unsubscribe function. */
export function subscribeChatFeed(listener: ChatFeedListener): () => void {
  listeners.add(listener);
  if (!channel) open();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && channel) {
      getClient().removeChannel(channel);
      channel = null;
    }
  };
}
