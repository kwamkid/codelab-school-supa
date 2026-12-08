// lib/chat/chat-store.ts — what the chat screen already knows, kept in module memory so it
// survives leaving /chat and coming back (App Router keeps client modules loaded) and
// switching rooms. Memory only — never sessionStorage/localStorage (parents' names/messages).
//
// Rule everywhere: show what is here at once, then revalidate from the DB and merge.
// The realtime feed (lib/chat/realtime-feed.ts) keeps it current between revalidations.

import type { ChatConversation, ChatMessage } from '@/types/models';
import type { ChatFunnelInfo } from '@/lib/chat/funnel';

export const MESSAGES_PER_PAGE = 50;
export const CONVERSATIONS_PER_PAGE = 30;

// ── messages per room ──────────────────────────────────────────────────────

export type RoomMessages = { messages: ChatMessage[]; hasMore: boolean };
const rooms = new Map<string, RoomMessages>();

export const getRoom = (id: string) => rooms.get(id);
export const setRoom = (id: string, entry: RoomMessages) => { rooms.set(id, entry); };
export const hasRoom = (id: string) => rooms.has(id);

/** same outbound bubble? (optimistic ↔ real row) — text by content, media/file by URL */
const sameOutbound = (a: ChatMessage, b: ChatMessage) =>
  a.direction === 'outbound' && b.direction === 'outbound' && a.messageType === b.messageType &&
  (b.mediaUrl ? a.mediaUrl === b.mediaUrl : a.content === b.content);

/**
 * Put one realtime row into a thread: update it if known, replace the optimistic bubble
 * it confirms, otherwise append. The ONE reducer for the open room and cached rooms.
 */
export function applyMessage(list: ChatMessage[], m: ChatMessage): ChatMessage[] {
  const idx = list.findIndex(x => x.id === m.id);
  if (idx !== -1) {
    const next = list.slice();
    next[idx] = m;
    return next;
  }
  if (m.direction === 'outbound') {
    const opt = list.findIndex(x => x.id.startsWith('optimistic-') && sameOutbound(x, m));
    if (opt !== -1) {
      const next = list.slice();
      next[opt] = m;
      return next;
    }
  }
  return [...list, m];
}

/** realtime row for a room that is NOT on screen → keep its cached thread current */
export function applyMessageToRoom(m: ChatMessage) {
  const room = rooms.get(m.conversationId);
  if (room) rooms.set(m.conversationId, { ...room, messages: applyMessage(room.messages, m) });
}

/** cached thread + fresh newest page → one list. No overlap with a full page = too much is new: take fresh only */
export function mergeFresh(cached: RoomMessages, fresh: ChatMessage[]): RoomMessages {
  const freshIds = new Set(fresh.map(m => m.id));
  const overlaps = cached.messages.some(m => freshIds.has(m.id));
  if (!overlaps && fresh.length === MESSAGES_PER_PAGE) return { messages: fresh, hasMore: true };
  const oldestFresh = fresh[0]?.createdAt.getTime() ?? Infinity;
  // keep older pages the user already scrolled to + local bubbles not confirmed by fresh rows
  const kept = cached.messages.filter(m => {
    if (freshIds.has(m.id)) return false;
    if (m.id.startsWith('optimistic-')) return !fresh.some(f => sameOutbound(m, f));
    return m.createdAt.getTime() < oldestFresh;
  });
  const messages = [...kept, ...fresh].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return { messages, hasMore: kept.some(m => !m.id.startsWith('optimistic-')) ? cached.hasMore : fresh.length === MESSAGES_PER_PAGE };
}

// ── conversation list ──────────────────────────────────────────────────────

export type ListSnapshot = { conversations: ChatConversation[]; hasMore: boolean };
let listSnapshot: ListSnapshot | null = null;
export const getListSnapshot = () => listSnapshot;
export const setListSnapshot = (s: ListSnapshot) => { listSnapshot = s; };

export const byLastMessage = (a: ChatConversation, b: ChatConversation) =>
  (b.lastMessageAt?.getTime() || 0) - (a.lastMessageAt?.getTime() || 0);

/**
 * Patch a list row from a realtime chat_conversations row (full new row) — no DB round-trip.
 * Contact/channel joins are not in the payload, so they are kept from the row we have.
 */
export function patchConversation(c: ChatConversation, row: Record<string, any>): ChatConversation {
  return {
    ...c,
    status: row.status ?? c.status,
    assignedTo: row.assigned_to || undefined,
    unreadCount: row.unread_count || 0,
    lastMessagePreview: row.last_message_preview || undefined,
    lastMessageAt: row.last_message_at ? new Date(row.last_message_at) : c.lastMessageAt,
    trialBookingId: row.trial_booking_id || undefined,
    enrollmentId: row.enrollment_id || undefined,
    openPendingCount: row.open_pending_count || 0,
    oldestPendingAt: row.oldest_pending_at ? new Date(row.oldest_pending_at) : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at) : c.updatedAt,
  };
}

// ── funnel (stage + ad source) per conversation ────────────────────────────

let funnelSnapshot: Record<string, ChatFunnelInfo> = {};
export const getFunnelSnapshot = () => funnelSnapshot;
export const setFunnelSnapshot = (m: Record<string, ChatFunnelInfo>) => { funnelSnapshot = m; };
