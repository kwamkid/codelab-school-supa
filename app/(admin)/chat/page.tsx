'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { getConversations, getMessages, sendParts, markConversationRead, mapMessage, getPendingItems, createPendingItem, setPendingItemStatus, getChatFunnel, setChatFunnelManual, getConversation, addContactTag, removeContactTag, addContactBranch, updateContactInfo, unlinkContactFromParent } from '@/lib/services/chat';
import { useChatFeed, useChatResync } from '@/hooks/useChatRealtime';
import {
  MESSAGES_PER_PAGE, CONVERSATIONS_PER_PAGE, getRoom, setRoom, hasRoom, applyMessage, applyMessageToRoom,
  mergeFresh, getListSnapshot, setListSnapshot, patchConversation, byLastMessage,
  getFunnelSnapshot, setFunnelSnapshot,
} from '@/lib/chat/chat-store';
import type { OutboundPart } from '@/lib/chat/outbound-parts';
import { partPreview } from '@/lib/chat/outbound-parts';
import type { QuickReplyVarContext } from '@/lib/chat/quick-reply-vars';
import type { ChatFunnelInfo, FunnelManual } from '@/lib/chat/funnel';
import { useAuth } from '@/hooks/useSupabaseAuth';
import { ChatConversation, ChatMessage, ChatPendingItem, Branch } from '@/types/models';
import { getBranches } from '@/lib/services/branches';
import { getParent, getStudentsByParent } from '@/lib/services/parents';
import { getEnrollmentsByParent } from '@/lib/services/enrollments';
import { getClass } from '@/lib/services/classes';
import { useBranch } from '@/contexts/BranchContext';
import { usePageRefresh } from '@/hooks/usePageRefresh';
import { toast } from 'sonner';
import ConversationList from '@/components/chat/conversation-list';
import MessageArea from '@/components/chat/message-area';
import ActionPanel from '@/components/chat/action-panel';
import { LinkParentModal } from '@/components/chat/link-parent-modal';
import { ChatSplitView, MobileView } from '@/components/chat/chat-layout';
import { TrialBookingForm } from '@/components/shared/trial-booking-form';
import { CompactEnrollmentForm } from '@/components/shared/compact-enrollment-form';
import { adminMutation } from '@/lib/admin-mutation';
import { authFetch } from '@/lib/auth-fetch';
import { OPEN_URL_EVENT, setStaleReloadUrl } from '@/components/ui/stale-page-overlay';
import { optimistic } from '@/lib/optimistic';

type PanelView = 'info' | 'trial' | 'enrollment';

export interface LinkedParentInfo {
  id: string;
  displayName: string;
  phone: string;
  createdAt?: Date;
  students?: {
    id: string;
    name: string;
    nickname?: string;
    schoolName?: string;
    gradeLevel?: string;
    enrollments?: { className: string; enrolledAt: Date }[];
  }[];
}


export default function ChatPage() {
  const { selectedBranchId } = useBranch();
  const { adminUser } = useAuth();

  // State
  // start from what this tab already knows (left /chat and came back) — revalidated below
  const [conversations, setConversations] = useState<ChatConversation[]>(() => getListSnapshot()?.conversations || []);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(() => !getListSnapshot());
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingMoreMessages, setLoadingMoreMessages] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingMoreConversations, setLoadingMoreConversations] = useState(false);
  const [hasMoreConversations, setHasMoreConversations] = useState(() => getListSnapshot()?.hasMore ?? true);
  const [mobileView, setMobileView] = useState<MobileView>('list');
  // Phone: inside a room the room header replaces the app top bar (.chat-room-open in globals.css)
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('chat-room-open', mobileView !== 'list');
    return () => root.classList.remove('chat-room-open');
  }, [mobileView]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkedParent, setLinkedParent] = useState<LinkedParentInfo | null>(null);
  const [panelView, setPanelView] = useState<PanelView>('info');
  const [pendingItems, setPendingItems] = useState<ChatPendingItem[]>([]);
  const pendingItemsRef = useRef(pendingItems);
  pendingItemsRef.current = pendingItems;
  // funnel stage + ad source per conversation (RPC get_chat_funnel)
  const [funnelMap, setFunnelMap] = useState<Record<string, ChatFunnelInfo>>(() => getFunnelSnapshot());

  // Counter for generating unique optimistic message IDs
  const optimisticIdRef = useRef(0);

  // Derived state
  const selectedConversation = conversations.find(c => c.id === selectedConversationId) || null;

  // Mobile: select conversation → switch to messages view
  // Room ↔ URL: an open room is its own history entry (/chat?c=<id>) on top of /chat, so the
  // phone's back (iOS swipe / Android back) closes the room to the list instead of leaving chat.
  const syncRoomUrl = (id: string | null) => {
    const url = id ? `/chat?c=${id}` : '/chat';
    const onRoom = new URLSearchParams(window.location.search).has('c');
    if (id && !onRoom) window.history.pushState({ ...window.history.state, chatRoom: id }, '', url);
    else window.history.replaceState({ ...window.history.state, chatRoom: id }, '', url);
  };

  const handleSelectConversation = useCallback((id: string) => {
    syncRoomUrl(id);
    setSelectedConversationId(id);
    setMobileView('messages');
    // A DB-search result may not be in the loaded list yet — fetch & add it so
    // the message thread and info panel can resolve `selectedConversation`.
    setConversations(prev => {
      if (prev.some(c => c.id === id)) return prev;
      getConversation(id)
        .then(conv => {
          if (conv) setConversations(p => (p.some(c => c.id === id) ? p : [conv, ...p]));
        })
        .catch(() => {});
      return prev;
    });
  }, []);

  // Mobile: back to conversation list
  const closeRoom = useCallback(() => {
    setMobileView('list');
    setSelectedConversationId(null);
  }, []);
  const handleBack = useCallback(() => {
    // our own room entry → go back through history (popstate closes the room); else just drop ?c=
    if (window.history.state?.chatRoom) window.history.back();
    else { syncRoomUrl(null); closeRoom(); }
  }, [closeRoom]);

  // Phone back / swipe: URL without ?c= → list, with ?c= → that room
  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(window.location.search).get('c');
      if (id) { setSelectedConversationId(id); setMobileView('messages'); }
      else closeRoom();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [closeRoom]);

  // Mobile: toggle action panel
  const handleTogglePanel = useCallback(() => {
    setMobileView(prev => prev === 'panel' ? 'messages' : 'panel');
  }, []);

  // Deep link /chat?c=<conversationId> opens that room (used by the stale-page reload)
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('c');
    if (id) {
      // opened straight into a room (push tap / reload) → put the list under it so back lands on /chat
      window.history.replaceState({ ...window.history.state, chatRoom: null }, '', '/chat');
      handleSelectConversation(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push tap while /chat is already open → open that room in place (no reload)
  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = new URL((e as CustomEvent<string>).detail, window.location.origin).searchParams.get('c');
      if (!id) return;
      e.preventDefault();
      handleSelectConversation(id);
    };
    window.addEventListener(OPEN_URL_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_URL_EVENT, onOpen);
  }, [handleSelectConversation]);

  // "หน้านี้เปิดค้างไว้นาน" → โหลดใหม่แล้วกลับมาห้องเดิม
  const selectedIdRef = useRef(selectedConversationId);
  selectedIdRef.current = selectedConversationId;
  useEffect(() => {
    setStaleReloadUrl(() => {
      const id = selectedIdRef.current;
      return id ? `/chat?c=${encodeURIComponent(id)}` : '/chat';
    });
    return () => setStaleReloadUrl(null);
  }, []);

  // Load branches on mount
  useEffect(() => {
    getBranches().then(setBranches).catch(() => {});
  }, []);

  // Load conversations on mount
  useEffect(() => {
    const load = async () => {
      const snapshot = getListSnapshot();
      try {
        if (!snapshot) setLoadingConversations(true);
        const data = await getConversations({ limit: CONVERSATIONS_PER_PAGE });
        if (snapshot) {
          // fresh first page wins; rows the user had scrolled to further down stay
          setConversations(prev => {
            const byId = new Map(prev.map(c => [c.id, c]));
            data.forEach(c => byId.set(c.id, c));
            return Array.from(byId.values()).sort(byLastMessage);
          });
        } else {
          setConversations(data);
          setHasMoreConversations(data.length === CONVERSATIONS_PER_PAGE);
        }
      } catch (error) {
        console.error('Error loading conversations:', error);
      } finally {
        setLoadingConversations(false);
      }
    };
    load();
  }, []);

  // Load more conversations (infinite scroll)
  const handleLoadMoreConversations = useCallback(async () => {
    if (loadingMoreConversations || !hasMoreConversations) return;
    try {
      setLoadingMoreConversations(true);
      const data = await getConversations({
        limit: CONVERSATIONS_PER_PAGE,
        offset: conversations.length,
      });
      setConversations(prev => [...prev, ...data]);
      setHasMoreConversations(data.length === CONVERSATIONS_PER_PAGE);
    } catch (error) {
      console.error('Error loading more conversations:', error);
    } finally {
      setLoadingMoreConversations(false);
    }
  }, [loadingMoreConversations, hasMoreConversations, conversations.length]);

  // Reset panel view when conversation changes
  useEffect(() => {
    setPanelView('info');
  }, [selectedConversationId]);

  // list + funnel → store (so leaving /chat and coming back shows them at once)
  useEffect(() => {
    if (!loadingConversations) setListSnapshot({ conversations, hasMore: hasMoreConversations });
  }, [conversations, hasMoreConversations, loadingConversations]);
  useEffect(() => { setFunnelSnapshot(funnelMap); }, [funnelMap]);

  // ── Message cache (per room) ──
  // `messagesOwnerRef` = which room the `messages` state belongs to, so the write-back
  // below never files room A's messages under room B during a switch.
  const messagesOwnerRef = useRef<string | null>(null);
  const prefetchingRef = useRef(new Set<string>());
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const id = messagesOwnerRef.current;
    if (id && id === selectedConversationId && !loadingMessages) {
      setRoom(id, { messages, hasMore: hasMoreMessages });
    }
  }, [messages, hasMoreMessages, loadingMessages, selectedConversationId]);

  // hover a row ~150ms → fetch its newest page in the background (click then shows it instantly)
  const handlePrefetchMessages = useCallback((id: string) => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      if (hasRoom(id) || prefetchingRef.current.has(id)) return;
      prefetchingRef.current.add(id);
      getMessages(id, MESSAGES_PER_PAGE)
        .then(data => {
          if (!hasRoom(id)) setRoom(id, { messages: data, hasMore: data.length === MESSAGES_PER_PAGE });
        })
        .catch(() => {})
        .finally(() => prefetchingRef.current.delete(id));
    }, 150);
  }, []);

  // Load messages when conversation is selected — cached → show now, then revalidate silently
  useEffect(() => {
    if (!selectedConversationId) {
      messagesOwnerRef.current = null;
      setMessages([]);
      setHasMoreMessages(false);
      return;
    }
    let cancelled = false;
    const id = selectedConversationId;
    const cached = getRoom(id);
    messagesOwnerRef.current = id;
    if (cached) {
      setMessages(cached.messages);
      setHasMoreMessages(cached.hasMore);
    } else {
      setMessages([]);
      setHasMoreMessages(false);
    }

    // stage can move from trial/enrollment data without any chat event — refresh the open room
    refreshFunnelRef.current([id]);

    // reset explicitly: a cancelled load of the previous room never cleared its spinner
    setLoadingMessages(!cached);

    const loadMessages = async () => {
      try {
        const data = await getMessages(id, MESSAGES_PER_PAGE);
        if (cancelled) return;
        // latest copy (the write-back effect keeps it in step with realtime rows that came meanwhile)
        const current = cached ? getRoom(id) : undefined;
        if (current) {
          const merged = mergeFresh(current, data);
          setMessages(merged.messages);
          setHasMoreMessages(merged.hasMore);
        } else {
          setMessages(data);
          setHasMoreMessages(data.length === MESSAGES_PER_PAGE);
        }
        // Mark as read
        await markConversationRead(selectedConversationId);
        // Update unread count in local state
        setConversations(prev =>
          prev.map(c =>
            c.id === selectedConversationId ? { ...c, unreadCount: 0 } : c
          )
        );
      } catch (error) {
        console.error('Error loading messages:', error);
      } finally {
        if (!cancelled) setLoadingMessages(false);
      }
    };
    loadMessages();
    return () => { cancelled = true; };
  }, [selectedConversationId]);

  // Load more (older) messages
  const handleLoadMoreMessages = useCallback(async () => {
    if (!selectedConversationId || loadingMoreMessages || !hasMoreMessages) return;
    const oldestMessage = messages[0];
    if (!oldestMessage) return;

    try {
      setLoadingMoreMessages(true);
      const olderMessages = await getMessages(
        selectedConversationId,
        MESSAGES_PER_PAGE,
        oldestMessage.createdAt.toISOString()
      );
      setMessages(prev => [...olderMessages, ...prev]);
      setHasMoreMessages(olderMessages.length === MESSAGES_PER_PAGE);
    } catch (error) {
      console.error('Error loading more messages:', error);
    } finally {
      setLoadingMoreMessages(false);
    }
  }, [selectedConversationId, loadingMoreMessages, hasMoreMessages, messages]);

  // ── Realtime (one shared feed: lib/chat/realtime-feed.ts) ──
  // Rows are applied straight from the payload — no DB round-trip per event (aoo pattern).
  const refreshFunnelRef = useRef<(ids: string[]) => void>(() => {}); // refreshFunnel is declared further down
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedConversationId;
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  // funnel_manual_at seen per conversation → refresh the funnel only when the admin choice changed
  const funnelManualSeenRef = useRef(new Map<string, string | null>());
  const fetchingConvRef = useRef(new Set<string>());

  const handleFeedMessage = useCallback((row: Record<string, any>, event: 'INSERT' | 'UPDATE') => {
    const message = mapMessage(row);
    if (message.conversationId !== selectedRef.current) {
      applyMessageToRoom(message); // keep a cached room current while it is off screen
      return;
    }
    setMessages(prev => applyMessage(prev, message));
    // the parent wrote while we are looking at the room → it is read
    if (event === 'INSERT' && message.direction === 'inbound') {
      markConversationRead(message.conversationId).catch(() => {});
    }
  }, []);

  const handleFeedConversation = useCallback((row: Record<string, any>, event: 'INSERT' | 'UPDATE') => {
    const id: string = row.id;
    const isSelected = id === selectedRef.current;

    // funnel: new chat, or the admin changed สนใจ/ไม่สนใจ/ติดต่อไม่ได้ (messages never move a stage)
    const manualAt = row.funnel_manual_at ?? null;
    const seen = funnelManualSeenRef.current;
    if (event === 'INSERT' || (seen.has(id) && seen.get(id) !== manualAt)) refreshFunnelRef.current([id]);
    seen.set(id, manualAt);

    const known = conversationsRef.current.some(c => c.id === id);
    if (known) {
      setConversations(prev => {
        const idx = prev.findIndex(c => c.id === id);
        if (idx === -1) return prev;
        const old = prev[idx];
        const updated = patchConversation(old, row);
        if (isSelected) updated.unreadCount = 0;
        const next = prev.slice();
        next[idx] = updated;
        // new message → jump to the top (sort only then, so marking read never reorders)
        return old.lastMessageAt?.getTime() !== updated.lastMessageAt?.getTime() ? next.sort(byLastMessage) : next;
      });
      return;
    }

    // not in the loaded list (new chat, or an old chat that came back) → needs the contact join once
    const isActivity = event === 'INSERT' || !!row.last_message_at;
    if (!isActivity || fetchingConvRef.current.has(id)) return;
    fetchingConvRef.current.add(id);
    getConversation(id)
      .then(conv => {
        if (!conv) return;
        setConversations(prev => (prev.some(c => c.id === id) ? prev : [conv, ...prev].sort(byLastMessage)));
      })
      .catch(() => {})
      .finally(() => fetchingConvRef.current.delete(id));
  }, []);

  useChatFeed({ onMessage: handleFeedMessage, onConversation: handleFeedConversation });



  // Send parts (text / image / video / file) in one request, with optimistic bubbles
  const handleSendParts = useCallback(
    (parts: OutboundPart[]) => {
      if (!selectedConversationId || parts.length === 0) return;
      const conversationId = selectedConversationId;
      const tempIds: string[] = [];

      setMessages(prev => [
        ...prev,
        ...parts.map((p): ChatMessage => {
          const id = `optimistic-${++optimisticIdRef.current}`;
          tempIds.push(id);
          return {
            id,
            conversationId,
            direction: 'outbound',
            senderType: 'admin',
            messageType: p.kind,
            content: p.kind === 'text' ? p.text : undefined,
            mediaUrl: p.kind === 'text' ? undefined : p.url,
            metadata: p.kind === 'file' ? { fileName: p.fileName, fileSize: p.fileSize } : undefined,
            status: 'pending',
            createdAt: new Date(),
          };
        }),
      ]);

      const preview = partPreview(parts[parts.length - 1]);
      setConversations(prev =>
        prev.map(c => (c.id === conversationId ? { ...c, lastMessagePreview: preview, lastMessageAt: new Date() } : c))
      );

      sendParts(conversationId, parts).catch((error) => {
        console.error('Error sending message:', error);
        setMessages(prev => prev.map(m => (tempIds.includes(m.id) ? { ...m, status: 'failed' as const } : m)));
        toast.error(`ส่งข้อความไม่สำเร็จ: ${error.message || ''}`);
      });
    },
    [selectedConversationId]
  );

  // Catch up on anything realtime missed (reconnect / tab back / online again)
  const handleResync = useCallback(async () => {
    try {
      const latest = await getConversations({ limit: CONVERSATIONS_PER_PAGE });
      setConversations(prev => {
        const byId = new Map(prev.map(c => [c.id, c]));
        for (const c of latest) {
          byId.set(c.id, c.id === selectedConversationId ? { ...c, unreadCount: 0 } : c);
        }
        return Array.from(byId.values()).sort(byLastMessage);
      });
    } catch { /* next trigger will retry */ }

    if (!selectedConversationId) return;
    try {
      const fresh = await getMessages(selectedConversationId, MESSAGES_PER_PAGE);
      setMessages(prev => mergeFresh({ messages: prev, hasMore: true }, fresh).messages);
      markConversationRead(selectedConversationId).catch(() => {});
    } catch { /* ignore */ }
  }, [selectedConversationId]);

  useChatResync(handleResync);
  usePageRefresh(handleResync);

  // ── รอคำตอบจากผู้ปกครอง ──
  const selectedPendingCount = selectedConversation?.openPendingCount ?? 0;
  const reloadPendingItems = useCallback(async () => {
    if (!selectedConversationId) { setPendingItems([]); return; }
    try {
      setPendingItems(await getPendingItems(selectedConversationId));
    } catch { /* keep */ }
  }, [selectedConversationId]);

  // reload when the room changes, or another admin changed the open count (realtime on conversations)
  useEffect(() => { reloadPendingItems(); }, [reloadPendingItems, selectedPendingCount]);

  // List badge/count follows on its own: DB trigger → chat_conversations UPDATE → realtime
  const upsertPendingLocal = useCallback((item: ChatPendingItem) => {
    setPendingItems(prev =>
      [item, ...prev.filter(p => p.id !== item.id)].sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())
    );
  }, []);

  const handleAddPending = useCallback(async (topic: string, opts?: { dueDate?: string; sourceMessageId?: string }) => {
    if (!selectedConversationId) return;
    const conversationId = selectedConversationId;
    const tempId = `temp-${Date.now()}`;
    await optimistic({
      apply: () => upsertPendingLocal({
        id: tempId, conversationId, topic, status: 'open', createdAt: new Date(),
        createdByName: adminUser?.displayName, dueDate: opts?.dueDate, sourceMessageId: opts?.sourceMessageId,
      }),
      run: () => createPendingItem({ conversationId, topic, ...opts }),
      onSaved: (item) => setPendingItems(prev => [item, ...prev.filter(p => p.id !== tempId && p.id !== item.id)]
        .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())),
      rollback: () => setPendingItems(prev => prev.filter(p => p.id !== tempId)),
      error: 'เพิ่มเรื่องที่รอคำตอบไม่สำเร็จ',
    });
  }, [selectedConversationId, upsertPendingLocal, adminUser?.displayName]);

  const handleSetPendingStatus = useCallback(async (id: string, status: 'open' | 'done' | 'cancelled', note?: string) => {
    const before = pendingItemsRef.current.find(p => p.id === id);
    if (!before) return;
    await optimistic({
      apply: () => upsertPendingLocal({
        ...before, status,
        closedAt: status === 'open' ? undefined : new Date(),
        closedByName: status === 'open' ? undefined : adminUser?.displayName,
        closeNote: status === 'open' ? undefined : note,
      }),
      run: () => setPendingItemStatus(id, status, note),
      onSaved: upsertPendingLocal,
      rollback: () => upsertPendingLocal(before),
    });
  }, [upsertPendingLocal, adminUser?.displayName]);

  // Refresh profile from platform API
  const handleRefreshProfile = useCallback(async () => {
    const contactId = selectedConversation?.contact?.id;
    if (!contactId) return;

    try {
      const res = await authFetch('/api/admin/chat/refresh-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contactId }),
      });
      const data = await res.json();
      if (!res.ok) {
        console.error('Refresh profile error:', data);
        toast.error(`${data.error || 'ไม่สามารถรีเฟรชโปรไฟล์ได้'}${data.details ? ': ' + data.details : ''}`);
        return;
      }
      // Update local state
      updateLocalContact(contactId, {
        displayName: data.displayName,
        avatarUrl: data.avatarUrl,
      });
      toast.success('รีเฟรชโปรไฟล์สำเร็จ');
    } catch {
      toast.error('ไม่สามารถรีเฟรชโปรไฟล์ได้');
    }
  }, [selectedConversation]);

  // Build the enriched linked-parent object (students + nickname + school + enrollments)
  const loadLinkedParentData = useCallback(async (parentId: string): Promise<LinkedParentInfo | null> => {
    const parent = await getParent(parentId);
    if (!parent) return null;
    const [students, enrollments] = await Promise.all([
      getStudentsByParent(parent.id),
      getEnrollmentsByParent(parent.id).catch(() => []),
    ]);
    // Resolve class names for the (few) enrolled classes
    const classIds = Array.from(new Set(enrollments.map(e => e.classId)));
    const classNames = new Map<string, string>();
    await Promise.all(classIds.map(async (cid) => {
      try {
        const c = await getClass(cid);
        if (c) classNames.set(cid, c.name);
      } catch { /* ignore */ }
    }));
    return {
      id: parent.id,
      displayName: parent.displayName || '',
      phone: parent.phone || '',
      createdAt: parent.createdAt,
      students: students.map(s => ({
        id: s.id,
        name: s.name,
        nickname: s.nickname || undefined,
        schoolName: s.schoolName || undefined,
        gradeLevel: s.gradeLevel || undefined,
        birthdate: s.birthdate,
        profileImage: s.profileImage || undefined,
        enrollments: enrollments
          .filter(e => e.studentId === s.id)
          .map(e => ({ className: classNames.get(e.classId) || 'คอร์ส', enrolledAt: e.enrolledAt })),
      })),
    };
  }, []);

  // Load linked parent when conversation changes
  useEffect(() => {
    if (!selectedConversation?.contact?.parentId) {
      setLinkedParent(null);
      return;
    }
    let cancelled = false;
    loadLinkedParentData(selectedConversation.contact.parentId)
      .then(data => { if (!cancelled) setLinkedParent(data); })
      .catch(() => { if (!cancelled) setLinkedParent(null); });
    return () => { cancelled = true; };
  }, [selectedConversation?.contact?.parentId, loadLinkedParentData]);

  // ── กรวยขาย + แหล่งโฆษณา ──
  const funnelLoadedRef = useRef<Set<string>>(new Set());
  const refreshFunnel = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    ids.forEach(id => funnelLoadedRef.current.add(id));
    try {
      const data = await getChatFunnel(ids);
      setFunnelMap(prev => ({ ...prev, ...data }));
    } catch (e) {
      console.error('funnel load error', e);
      ids.forEach(id => funnelLoadedRef.current.delete(id));
    }
  }, []);

  // load for rows we have not seen yet (list pages, DB search results, realtime inserts)
  useEffect(() => {
    const missing = conversations.map(c => c.id).filter(id => !funnelLoadedRef.current.has(id));
    if (missing.length) refreshFunnel(missing);
  }, [conversations, refreshFunnel]);

  refreshFunnelRef.current = refreshFunnel;
  const loadFunnelIfMissing = useCallback((ids: string[]) => {
    const missing = ids.filter(id => !funnelLoadedRef.current.has(id));
    if (missing.length) refreshFunnel(missing);
  }, [refreshFunnel]);

  const handleSetFunnelManual = useCallback(async (manual: FunnelManual | null, subjectIds?: string[]) => {
    if (!selectedConversationId) return;
    const id = selectedConversationId;
    const before = funnelMap[id];
    if (!before) return;
    // the guess the server will confirm: an exit shows at once; "สนใจ" lifts only a brand-new chat
    const guessStage = manual === 'not_interested' || manual === 'unreachable' ? manual
      : manual === 'interested' && before.stage === 'new' ? 'interested'
      : manual === null && (before.stage === 'not_interested' || before.stage === 'unreachable' || before.stage === 'interested') ? 'new'
      : before.stage;
    await optimistic({
      apply: () => setFunnelMap(prev => ({
        ...prev,
        [id]: { ...before, manual, stage: guessStage, manualByName: adminUser?.displayName ?? before.manualByName,
          interestSubjectIds: subjectIds ?? before.interestSubjectIds },
      })),
      run: () => setChatFunnelManual(id, manual, subjectIds),
      onSaved: () => { refreshFunnel([id]); }, // real stage from the RPC (data may outrank the guess)
      rollback: () => setFunnelMap(prev => ({ ...prev, [id]: before })),
    });
  }, [selectedConversationId, funnelMap, refreshFunnel, adminUser?.displayName]);

  // Values for quick-reply variables in the open room
  const varContext = useMemo<QuickReplyVarContext>(() => ({
    parentName: linkedParent?.displayName || selectedConversation?.contact?.displayName,
    kidNames: (linkedParent?.students || []).map(s => s.nickname || s.name).filter(Boolean),
    branchNames: (selectedConversation?.contact?.branchIds || [])
      .map(id => branches.find(b => b.id === id)?.name)
      .filter((n): n is string => !!n),
    adminName: adminUser?.displayName,
  }), [linkedParent, selectedConversation?.contact?.displayName, selectedConversation?.contact?.branchIds, branches, adminUser]);

  // Helper to update contact in local conversations state
  const updateLocalContact = useCallback((contactId: string, patch: Record<string, any>) => {
    setConversations(prev =>
      prev.map(c => {
        if (c.contact?.id !== contactId) return c;
        return { ...c, contact: { ...c.contact, ...patch } };
      })
    );
  }, []);

  // contact patch computed from the contact as it is NOW (several quick edits in a row stay correct)
  const patchLocalContact = useCallback((contactId: string, fn: (c: NonNullable<ChatConversation['contact']>) => Record<string, any>) => {
    setConversations(prev => prev.map(c => (c.contact?.id === contactId && c.contact ? { ...c, contact: { ...c.contact, ...fn(c.contact) } } : c)));
  }, []);
  const withTag = (tags: string[] | undefined, tag: string) => (tags?.includes(tag) ? tags : [...(tags || []), tag]);
  const withoutTag = (tags: string[] | undefined, tag: string) => (tags || []).filter(t => t !== tag);

  // Tags / branches — show first, save after, undo on failure (lib/optimistic.ts)
  const handleAddTag = useCallback((tag: string) => {
    const contactId = selectedConversation?.contact?.id;
    if (!contactId) return;
    optimistic({
      apply: () => patchLocalContact(contactId, c => ({ tags: withTag(c.tags, tag) })),
      run: () => addContactTag(contactId, tag),
      rollback: () => patchLocalContact(contactId, c => ({ tags: withoutTag(c.tags, tag) })),
      error: `เพิ่มแท็ก "${tag}" ไม่สำเร็จ`,
    });
  }, [selectedConversation?.contact?.id, patchLocalContact]);

  const handleRemoveTag = useCallback((tag: string) => {
    const contactId = selectedConversation?.contact?.id;
    if (!contactId) return;
    optimistic({
      apply: () => patchLocalContact(contactId, c => ({ tags: withoutTag(c.tags, tag) })),
      run: () => removeContactTag(contactId, tag),
      rollback: () => patchLocalContact(contactId, c => ({ tags: withTag(c.tags, tag) })),
      error: `ลบแท็ก "${tag}" ไม่สำเร็จ`,
    });
  }, [selectedConversation?.contact?.id, patchLocalContact]);

  const handleAddBranch = useCallback((branchId: string) => {
    const contactId = selectedConversation?.contact?.id;
    if (!contactId) return;
    optimistic({
      apply: () => patchLocalContact(contactId, c => ({ branchIds: withTag(c.branchIds, branchId) })),
      run: () => addContactBranch(contactId, branchId),
      rollback: () => patchLocalContact(contactId, c => ({ branchIds: withoutTag(c.branchIds, branchId) })),
      error: 'เพิ่มสาขาไม่สำเร็จ',
    });
  }, [selectedConversation?.contact?.id, patchLocalContact]);

  const handleRemoveBranch = useCallback((branchId: string) => {
    const contactId = selectedConversation?.contact?.id;
    if (!contactId) return;
    let next: string[] = [];
    optimistic({
      apply: () => patchLocalContact(contactId, c => { next = withoutTag(c.branchIds, branchId); return { branchIds: next }; }),
      run: () => updateContactInfo(contactId, { branchIds: next }),
      rollback: () => patchLocalContact(contactId, c => ({ branchIds: withTag(c.branchIds, branchId) })),
      error: 'เอาสาขาออกไม่สำเร็จ',
    });
  }, [selectedConversation?.contact?.id, patchLocalContact]);

  // Link/unlink parent
  const handleParentLinked = useCallback(async (parentId: string) => {
    const contactId = selectedConversation?.contact?.id;
    if (!contactId) return;
    updateLocalContact(contactId, { parentId });
    // Load parent details
    try {
      const data = await loadLinkedParentData(parentId);
      if (data) setLinkedParent(data);
    } catch {}
  }, [selectedConversation, updateLocalContact, loadLinkedParentData]);

  const handleUnlinkParent = useCallback(async () => {
    const contactId = selectedConversation?.contact?.id;
    if (!contactId) return;
    try {
      await unlinkContactFromParent(contactId);
      updateLocalContact(contactId, { parentId: undefined });
      setLinkedParent(null);
    } catch (error) {
      console.error('Error unlinking parent:', error);
    }
  }, [selectedConversation, updateLocalContact]);

  // Action handlers — show inline forms in action panel
  const handleTrialBooking = useCallback(() => {
    setPanelView('trial');
    setMobileView('panel');
  }, []);

  const handleEnrollment = useCallback(() => {
    setPanelView('enrollment');
    setMobileView('panel');
  }, []);

  const handleFormCancel = useCallback(() => {
    setPanelView('info');
  }, []);

  // After successful trial booking from chat
  const handleTrialSuccess = useCallback(async (bookingId: string) => {
    setPanelView('info');
    const contact = selectedConversation?.contact;
    if (!contact) return;

    try {
      // Auto-tag "ทดลองเรียน"
      await addContactTag(contact.id, 'ทดลองเรียน');
      const currentTags = contact.tags || [];
      if (!currentTags.includes('ทดลองเรียน')) {
        updateLocalContact(contact.id, { tags: [...currentTags, 'ทดลองเรียน'] });
      }
      // Update conversation with trialBookingId
      await adminMutation({
        table: 'chat_conversations',
        operation: 'update',
        data: { trial_booking_id: bookingId },
        match: { id: selectedConversation!.id },
      });
    } catch {}

    toast.success('สร้างการจองทดลองเรียนสำเร็จ');
  }, [selectedConversation, updateLocalContact]);

  // After successful enrollment from chat
  const handleEnrollSuccess = useCallback(async (result: { enrollmentId: string; invoiceId?: string }) => {
    setPanelView('info');
    const contact = selectedConversation?.contact;
    if (!contact) return;

    try {
      // Auto-tag "ลงทะเบียน"
      await addContactTag(contact.id, 'ลงทะเบียน');
      const currentTags = contact.tags || [];
      if (!currentTags.includes('ลงทะเบียน')) {
        updateLocalContact(contact.id, { tags: [...currentTags, 'ลงทะเบียน'] });
      }
      // Update conversation with enrollmentId
      await adminMutation({
        table: 'chat_conversations',
        operation: 'update',
        data: { enrollment_id: result.enrollmentId },
        match: { id: selectedConversation!.id },
      });
    } catch {}

    toast.success('ลงทะเบียนสำเร็จ');
  }, [selectedConversation, updateLocalContact]);

  return (
    <>
      <ChatSplitView
        mobileView={mobileView}
        list={
          <ConversationList
            conversations={conversations}
            selectedId={selectedConversationId}
            onSelect={handleSelectConversation}
            onPrefetch={handlePrefetchMessages}
            loading={loadingConversations}
            branches={branches}
            topBranchId={selectedBranchId}
            onLoadMore={handleLoadMoreConversations}
            funnelMap={funnelMap}
            onNeedFunnel={loadFunnelIfMissing}
            hasMore={hasMoreConversations}
            loadingMore={loadingMoreConversations}
          />
        }
        messages={
          <MessageArea
            key={selectedConversationId || 'none'}
            conversation={selectedConversation}
            messages={messages}
            loading={loadingMessages}
            onSendParts={handleSendParts}
            varContext={varContext}
            funnel={selectedConversationId ? funnelMap[selectedConversationId] : undefined}
            pendingItems={pendingItems}
            onAddPending={handleAddPending}
            onSetPendingStatus={handleSetPendingStatus}
            branches={branches}
            // linkedParent loads after the room opens — never offer the previous room's number
            phone={(linkedParent && linkedParent.id === selectedConversation?.contact?.parentId ? linkedParent.phone : '') || selectedConversation?.contact?.phone || undefined}
            onBack={handleBack}
            onTogglePanel={handleTogglePanel}
            onTrialBooking={handleTrialBooking}
            onEnrollment={handleEnrollment}
            hasMore={hasMoreMessages}
            loadingMore={loadingMoreMessages}
            onLoadMore={handleLoadMoreMessages}
          />
        }
        panel={
          <ActionPanel
            conversation={selectedConversation}
            branches={branches}
            panelView={panelView}
            onTrialBooking={handleTrialBooking}
            onEnrollment={handleEnrollment}
            onAddTag={handleAddTag}
            onRemoveTag={handleRemoveTag}
            onAddBranch={handleAddBranch}
            onRemoveBranch={handleRemoveBranch}
            onLinkParent={() => setShowLinkModal(true)}
            onUnlinkParent={handleUnlinkParent}
            onRefreshProfile={handleRefreshProfile}
            linkedParent={linkedParent}
            pendingItems={pendingItems}
            messages={messages}
            funnel={selectedConversationId ? funnelMap[selectedConversationId] : undefined}
            onSetFunnelManual={handleSetFunnelManual}
            onAddPending={handleAddPending}
            onSetPendingStatus={handleSetPendingStatus}
            onBack={() => {
              if (panelView !== 'info') {
                setPanelView('info');
              } else {
                setMobileView('messages');
              }
            }}
            trialFormNode={
              panelView === 'trial' ? (
                <TrialBookingForm
                  context="chat"
                  prefill={{
                    parentName: selectedConversation?.contact?.displayName,
                    parentPhone: selectedConversation?.contact?.phone,
                    parentId: selectedConversation?.contact?.parentId,
                    contactId: selectedConversation?.contact?.id,
                    conversationId: selectedConversation?.id,
                    branchId: selectedBranchId || undefined,
                  }}
                  onSuccess={handleTrialSuccess}
                  onCancel={handleFormCancel}
                />
              ) : null
            }
            enrollFormNode={
              panelView === 'enrollment' ? (
                <CompactEnrollmentForm
                  context="chat"
                  prefill={{
                    parentId: selectedConversation?.contact?.parentId,
                    parentName: selectedConversation?.contact?.displayName,
                    parentPhone: selectedConversation?.contact?.phone,
                    contactId: selectedConversation?.contact?.id,
                    conversationId: selectedConversation?.id,
                    branchId: selectedBranchId || undefined,
                  }}
                  onSuccess={handleEnrollSuccess}
                  onCancel={handleFormCancel}
                />
              ) : null
            }
          />
        }
      />

      {/* Link Parent Modal */}
      {selectedConversation?.contact && (
        <LinkParentModal
          open={showLinkModal}
          onClose={() => setShowLinkModal(false)}
          contactId={selectedConversation.contact.id}
          contactName={selectedConversation.contact.displayName}
          contactPhone={selectedConversation.contact.phone}
          onLinked={handleParentLinked}
        />
      )}

    </>
  );
}
