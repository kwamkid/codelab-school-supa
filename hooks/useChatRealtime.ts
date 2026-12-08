// hooks/useChatRealtime.ts — React side of the shared chat realtime feed
// (lib/chat/realtime-feed.ts: one channel for every chat screen, like aoo).

import { useEffect, useRef, useState } from 'react';
import { subscribeChatFeed, CHAT_RESYNC_EVENT, type ChatFeedListener } from '@/lib/chat/realtime-feed';
import { getTotalUnreadCount } from '@/lib/services/chat';

/** Listen to every chat message / conversation row change. Callbacks may change every render. */
export function useChatFeed(listener: ChatFeedListener) {
  const ref = useRef(listener);
  ref.current = listener;
  useEffect(() => subscribeChatFeed({
    onMessage: (row, ev) => ref.current.onMessage?.(row, ev),
    onConversation: (row, ev) => ref.current.onConversation?.(row, ev),
  }), []);
}

/**
 * Total unread chat messages for the sidebar badge: loads once, then re-counts after
 * conversation changes on the shared feed (bursts collapsed into one query), with a slow
 * poll as a safety net.
 */
export function useChatUnreadTotal(enabled: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = () => getTotalUnreadCount().then(n => { if (alive) setCount(n); }).catch(() => {});
    const soon = () => {
      if (timer) return;
      timer = setTimeout(() => { timer = null; load(); }, 800);
    };
    load();
    const poll = setInterval(load, 120_000);
    const off = subscribeChatFeed({ onConversation: soon });
    window.addEventListener(CHAT_RESYNC_EVENT, soon);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      off();
      window.removeEventListener(CHAT_RESYNC_EVENT, soon);
    };
  }, [enabled]);
  return count;
}

// ── Catch-up after a gap ─────────────────────────────────────────────────────
// postgres_changes does not replay what happened while the socket was down
// (tab hidden, laptop asleep, Wi-Fi drop). These triggers tell the page to
// re-fetch the newest rows and merge them in.

const HIDDEN_RESYNC_MS = 5_000;

/**
 * Calls `onResync` when the page may have missed realtime events: the channel
 * reconnected, the tab came back after being hidden > 5 s, or the browser went
 * back online. Burst-safe (one call per second at most).
 */
export function useChatResync(onResync: () => void) {
  const cbRef = useRef(onResync);
  cbRef.current = onResync;

  useEffect(() => {
    let hiddenAt = 0;
    let last = 0;
    const fire = () => {
      const now = Date.now();
      if (now - last < 1_000) return;
      last = now;
      cbRef.current();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > HIDDEN_RESYNC_MS) {
        hiddenAt = 0;
        fire();
      }
    };
    window.addEventListener(CHAT_RESYNC_EVENT, fire);
    window.addEventListener('online', fire);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener(CHAT_RESYNC_EVENT, fire);
      window.removeEventListener('online', fire);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}
