// lib/services/chat.ts — Client-side chat service

import {
  ChatChannel,
  ChatContact,
  ChatConversation,
  ChatMessage,
  ChatQuickReply,
  ChatPendingItem,
  QuickReplyFile,
} from '@/types/models';
import { getClient } from '@/lib/supabase/client';
import { adminMutation } from '@/lib/admin-mutation';
import { authFetch } from '@/lib/auth-fetch';
import type { OutboundPart } from '@/lib/chat/outbound-parts';
import type { ChatFunnelInfo, FunnelManual } from '@/lib/chat/funnel';

// === Row mappers ===

function mapChannel(row: any): ChatChannel {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    platformId: row.platform_id || undefined,
    platformName: row.platform_name || undefined,
    platformAvatarUrl: row.platform_avatar_url || undefined,
    credentials: row.credentials || {},
    webhookSecret: row.webhook_secret || undefined,
    webhookVerified: row.webhook_verified || false,
    isActive: row.is_active ?? true,
    branchId: row.branch_id || undefined,
    createdAt: new Date(row.created_at),
    updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
  };
}

function mapContact(row: any): ChatContact {
  return {
    id: row.id,
    channelId: row.channel_id,
    platformUserId: row.platform_user_id,
    displayName: row.display_name || undefined,
    avatarUrl: row.avatar_url || undefined,
    parentId: row.parent_id || undefined,
    phone: row.phone || undefined,
    email: row.email || undefined,
    tags: row.tags || [],
    branchIds: row.branch_ids || [],
    isGroup: row.is_group || false,
    groupId: row.group_id || undefined,
    memberCount: row.member_count || undefined,
    customData: row.custom_data || undefined,
    lastMessageAt: row.last_message_at ? new Date(row.last_message_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
  };
}

export function mapConversation(row: any): ChatConversation {
  return {
    id: row.id,
    channelId: row.channel_id,
    contactId: row.contact_id,
    status: row.status,
    assignedTo: row.assigned_to || undefined,
    unreadCount: row.unread_count || 0,
    lastMessagePreview: row.last_message_preview || undefined,
    lastMessageAt: row.last_message_at ? new Date(row.last_message_at) : undefined,
    trialBookingId: row.trial_booking_id || undefined,
    enrollmentId: row.enrollment_id || undefined,
    openPendingCount: row.open_pending_count || 0,
    oldestPendingAt: row.oldest_pending_at ? new Date(row.oldest_pending_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: row.updated_at ? new Date(row.updated_at) : undefined,
    contact: row.chat_contacts ? mapContact(row.chat_contacts) : undefined,
    channel: row.chat_channels ? mapChannel(row.chat_channels) : undefined,
  };
}

export function mapMessage(row: any): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    direction: row.direction,
    senderType: row.sender_type,
    senderId: row.sender_id || undefined,
    senderName: row.sender_name || undefined,
    senderAvatarUrl: row.sender_avatar_url || undefined,
    messageType: row.message_type,
    content: row.content || undefined,
    mediaUrl: row.media_url || undefined,
    mediaMetadata: row.media_metadata || undefined,
    platformMessageId: row.platform_message_id || undefined,
    status: row.status,
    errorMessage: row.error_message || undefined,
    metadata: row.metadata || undefined,
    createdAt: new Date(row.created_at),
  };
}

function mapQuickReply(row: any): ChatQuickReply {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    imageUrl: row.image_url || (row.images?.[0]) || undefined,
    images: row.images || [],
    files: Array.isArray(row.files) ? row.files : [],
    category: row.category || 'general',
    sortOrder: row.sort_order || 0,
    isActive: row.is_active ?? true,
    createdBy: row.created_by || undefined,
    createdAt: new Date(row.created_at),
  };
}

// === Channels ===

export async function getChannels(): Promise<ChatChannel[]> {
  const supabase = getClient();
  const { data, error } = await (supabase as any)
    .from('chat_channels')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(mapChannel);
}

export async function getChannel(id: string): Promise<ChatChannel | null> {
  const supabase = getClient();
  const { data, error } = await (supabase as any)
    .from('chat_channels')
    .select('*')
    .eq('id', id)
    .single();
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data ? mapChannel(data) : null;
}

export async function createChannel(data: {
  type: ChatChannel['type'];
  name: string;
  platformId?: string;
  platformName?: string;
  credentials: Record<string, string>;
  branchId?: string;
  createdBy?: string;
}): Promise<string> {
  const result = await adminMutation<{ id: string }[]>({
    table: 'chat_channels',
    operation: 'insert',
    data: {
      type: data.type,
      name: data.name,
      platform_id: data.platformId || null,
      platform_name: data.platformName || null,
      credentials: data.credentials,
      is_active: true,
      branch_id: data.branchId || null,
      created_by: data.createdBy || null,
    },
    options: { select: 'id', single: true },
  });
  return (result as any).id;
}

export async function updateChannel(id: string, data: Partial<{
  name: string;
  credentials: Record<string, string>;
  isActive: boolean;
  platformId: string;
  platformName: string;
  webhookVerified: boolean;
}>): Promise<void> {
  const updateData: any = { updated_at: new Date().toISOString() };
  if (data.name !== undefined) updateData.name = data.name;
  if (data.credentials !== undefined) updateData.credentials = data.credentials;
  if (data.isActive !== undefined) updateData.is_active = data.isActive;
  if (data.platformId !== undefined) updateData.platform_id = data.platformId;
  if (data.platformName !== undefined) updateData.platform_name = data.platformName;
  if (data.webhookVerified !== undefined) updateData.webhook_verified = data.webhookVerified;

  await adminMutation({
    table: 'chat_channels',
    operation: 'update',
    data: updateData,
    match: { id },
  });
}

export async function deleteChannel(id: string): Promise<void> {
  await adminMutation({
    table: 'chat_channels',
    operation: 'delete',
    data: {},
    match: { id },
  });
}

// === Conversations ===

export async function getConversations(filters?: {
  channelId?: string;
  channelType?: string;
  status?: string;
  assignedTo?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<ChatConversation[]> {
  const supabase = getClient();
  const limit = filters?.limit ?? 30;
  const offset = filters?.offset ?? 0;

  let query = (supabase as any)
    .from('chat_conversations')
    .select('*, chat_contacts(id, display_name, avatar_url, phone, parent_id, tags, branch_ids), chat_channels(id, type, name)')
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .range(offset, offset + limit - 1);

  if (filters?.channelId) query = query.eq('channel_id', filters.channelId);
  if (filters?.channelType) query = query.eq('chat_channels.type', filters.channelType);
  if (filters?.status) query = query.eq('status', filters.status);
  if (filters?.assignedTo) query = query.eq('assigned_to', filters.assignedTo);

  const { data, error } = await query;
  if (error) throw error;

  let conversations = (data || []).map(mapConversation);

  // Client-side search by contact name/phone
  if (filters?.search) {
    const q = filters.search.toLowerCase();
    conversations = conversations.filter(c =>
      c.contact?.displayName?.toLowerCase().includes(q) ||
      c.contact?.phone?.includes(q) ||
      c.lastMessagePreview?.toLowerCase().includes(q)
    );
  }

  return conversations;
}

/**
 * Server-side search across ALL conversations (not just the loaded page).
 * Matches contacts by display name (partial), phone (partial), or tag (exact).
 * Used as the 2nd step when the in-memory search over loaded conversations finds nothing.
 */
export async function searchConversations(query: string, limit = 30): Promise<ChatConversation[]> {
  const raw = query.trim();
  if (!raw) return [];
  const supabase = getClient();

  // Sanitize for the PostgREST or() filter (commas/parens break its grammar)
  const safe = raw.replace(/[,()]/g, ' ').trim();

  const contactIds = new Set<string>();

  // Name / phone partial match
  if (safe) {
    const { data: nameMatches } = await (supabase as any)
      .from('chat_contacts')
      .select('id')
      .or(`display_name.ilike.*${safe}*,phone.ilike.*${safe}*`)
      .limit(200);
    (nameMatches || []).forEach((r: any) => contactIds.add(r.id));
  }

  // Tag exact match (text[] contains)
  const { data: tagMatches } = await (supabase as any)
    .from('chat_contacts')
    .select('id')
    .contains('tags', [raw])
    .limit(200);
  (tagMatches || []).forEach((r: any) => contactIds.add(r.id));

  if (contactIds.size === 0) return [];

  const { data, error } = await (supabase as any)
    .from('chat_conversations')
    .select('*, chat_contacts(id, display_name, avatar_url, phone, parent_id, tags, branch_ids), chat_channels(id, type, name)')
    .in('contact_id', Array.from(contactIds))
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) throw error;
  return (data || []).map(mapConversation);
}

/**
 * Fetch conversations across the whole DB whose contact has ANY of the given tags.
 * Used to make the tag filter search the entire database, not just loaded rows.
 */
export async function getConversationsByTags(tags: string[], limit = 200): Promise<ChatConversation[]> {
  const list = (tags || []).filter(Boolean);
  if (list.length === 0) return [];
  const supabase = getClient();

  const { data: contacts } = await (supabase as any)
    .from('chat_contacts')
    .select('id')
    .overlaps('tags', list)
    .limit(500);

  const contactIds = (contacts || []).map((r: any) => r.id);
  if (contactIds.length === 0) return [];

  const { data, error } = await (supabase as any)
    .from('chat_conversations')
    .select('*, chat_contacts(id, display_name, avatar_url, phone, parent_id, tags, branch_ids), chat_channels(id, type, name)')
    .in('contact_id', contactIds)
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) throw error;
  return (data || []).map(mapConversation);
}

export async function getConversation(id: string): Promise<ChatConversation | null> {
  const supabase = getClient();
  const { data, error } = await (supabase as any)
    .from('chat_conversations')
    .select('*, chat_contacts(id, display_name, avatar_url, phone, parent_id, tags, branch_ids), chat_channels(id, type, name)')
    .eq('id', id)
    .single();
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data ? mapConversation(data) : null;
}

export async function assignConversation(conversationId: string, adminUserId: string): Promise<void> {
  await adminMutation({
    table: 'chat_conversations',
    operation: 'update',
    data: {
      assigned_to: adminUserId,
      status: 'assigned',
      updated_at: new Date().toISOString(),
    },
    match: { id: conversationId },
  });
}

export async function resolveConversation(conversationId: string): Promise<void> {
  await adminMutation({
    table: 'chat_conversations',
    operation: 'update',
    data: {
      status: 'resolved',
      unread_count: 0,
      updated_at: new Date().toISOString(),
    },
    match: { id: conversationId },
  });
}

export async function reopenConversation(conversationId: string): Promise<void> {
  await adminMutation({
    table: 'chat_conversations',
    operation: 'update',
    data: {
      status: 'open',
      updated_at: new Date().toISOString(),
    },
    match: { id: conversationId },
  });
}

export async function markConversationRead(conversationId: string): Promise<void> {
  console.log('[Chat] markConversationRead:', conversationId);
  try {
    await adminMutation({
      table: 'chat_conversations',
      operation: 'update',
      data: {
        unread_count: 0,
        updated_at: new Date().toISOString(),
      },
      match: { id: conversationId },
    });
    console.log('[Chat] markConversationRead success');
  } catch (error) {
    console.error('[Chat] markConversationRead error:', error);
    throw error;
  }
}

export async function updateConversationAction(conversationId: string, data: {
  trialBookingId?: string;
  enrollmentId?: string;
}): Promise<void> {
  const updateData: any = { updated_at: new Date().toISOString() };
  if (data.trialBookingId !== undefined) updateData.trial_booking_id = data.trialBookingId;
  if (data.enrollmentId !== undefined) updateData.enrollment_id = data.enrollmentId;

  await adminMutation({
    table: 'chat_conversations',
    operation: 'update',
    data: updateData,
    match: { id: conversationId },
  });
}

// === Messages ===

export async function getMessages(conversationId: string, limit = 50, before?: string): Promise<ChatMessage[]> {
  const supabase = getClient();
  let query = (supabase as any)
    .from('chat_messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (before) {
    query = query.lt('created_at', before);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(mapMessage).reverse(); // reverse to show oldest first
}

/**
 * Send one or more parts (text / image / video / file) in ONE request.
 * LINE packs up to 5 per push (saves credits); FB/IG sends them in order.
 */
export async function sendParts(
  conversationId: string,
  parts: OutboundPart[],
  quickReplyItems?: { label: string; text?: string }[]
): Promise<void> {
  const res = await authFetch('/api/admin/chat/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId, parts, quickReplyItems }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to send message');
  }
}

export async function sendMessage(
  conversationId: string,
  content: string,
  messageType = 'text',
  mediaUrl?: string,
  quickReplyItems?: { label: string; text?: string }[]
): Promise<void> {
  const parts: OutboundPart[] = [];
  if (mediaUrl && (messageType === 'image' || messageType === 'video')) parts.push({ kind: messageType, url: mediaUrl });
  if (content) parts.push({ kind: 'text', text: content });
  await sendParts(conversationId, parts, quickReplyItems);
}

/** Send text blocks + images in 1 API request (saves LINE credits) */
export async function sendBatchMessage(
  conversationId: string,
  textBlocks: string[],
  imageUrls: string[]
): Promise<void> {
  await sendParts(conversationId, [
    ...textBlocks.map((text): OutboundPart => ({ kind: 'text', text })),
    ...imageUrls.map((url): OutboundPart => ({ kind: 'image', url })),
  ]);
}

// === Contacts ===

export async function getContact(id: string): Promise<ChatContact | null> {
  const supabase = getClient();
  const { data, error } = await (supabase as any)
    .from('chat_contacts')
    .select('*')
    .eq('id', id)
    .single();
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
  return data ? mapContact(data) : null;
}

export async function linkContactToParent(contactId: string, parentId: string): Promise<void> {
  await adminMutation({
    table: 'chat_contacts',
    operation: 'update',
    data: {
      parent_id: parentId,
      updated_at: new Date().toISOString(),
    },
    match: { id: contactId },
  });

  // For LINE contacts, sync the LINE profile (name/avatar/user id) onto the parent
  // so the parent detail page shows the real LINE display name instead of being blank.
  try {
    const contact = await getContact(contactId);
    if (!contact) return;
    const channel = await getChannel(contact.channelId);
    if (channel?.type !== 'line' || !contact.platformUserId) return;

    // NOTE: parents has no updated_at column — do not include it here.
    const parentUpdate: Record<string, any> = {
      line_user_id: contact.platformUserId,
    };
    if (contact.displayName) parentUpdate.line_display_name = contact.displayName;
    if (contact.avatarUrl) parentUpdate.picture_url = contact.avatarUrl;

    await adminMutation({
      table: 'parents',
      operation: 'update',
      data: parentUpdate,
      match: { id: parentId },
    });
  } catch (err) {
    // Non-fatal: the contact↔parent link already succeeded above.
    console.error('Error syncing LINE profile to parent:', err);
  }
}

export async function updateContactInfo(contactId: string, data: {
  phone?: string;
  email?: string;
  tags?: string[];
  branchIds?: string[];
}): Promise<void> {
  const updateData: any = { updated_at: new Date().toISOString() };
  if (data.phone !== undefined) updateData.phone = data.phone;
  if (data.email !== undefined) updateData.email = data.email;
  if (data.tags !== undefined) updateData.tags = data.tags;
  if (data.branchIds !== undefined) updateData.branch_ids = data.branchIds;

  await adminMutation({
    table: 'chat_contacts',
    operation: 'update',
    data: updateData,
    match: { id: contactId },
  });
}

export async function addContactBranch(contactId: string, branchId: string): Promise<void> {
  const contact = await getContact(contactId);
  if (!contact) return;
  const branchIds = contact.branchIds || [];
  if (!branchIds.includes(branchId)) {
    await updateContactInfo(contactId, { branchIds: [...branchIds, branchId] });
  }
}

export async function addContactTag(contactId: string, tag: string): Promise<void> {
  const contact = await getContact(contactId);
  if (!contact) return;
  const tags = contact.tags || [];
  if (!tags.includes(tag)) {
    await updateContactInfo(contactId, { tags: [...tags, tag] });
  }
}

export async function removeContactTag(contactId: string, tag: string): Promise<void> {
  const contact = await getContact(contactId);
  if (!contact) return;
  await updateContactInfo(contactId, { tags: (contact.tags || []).filter(t => t !== tag) });
}

export async function unlinkContactFromParent(contactId: string): Promise<void> {
  await adminMutation({
    table: 'chat_contacts',
    operation: 'update',
    data: {
      parent_id: null,
      updated_at: new Date().toISOString(),
    },
    match: { id: contactId },
  });
}

// === Quick Replies ===

export async function getQuickReplies(category?: string): Promise<ChatQuickReply[]> {
  const supabase = getClient();
  let query = (supabase as any)
    .from('chat_quick_replies')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (category) query = query.eq('category', category);

  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(mapQuickReply);
}

export async function createQuickReply(data: {
  title: string;
  content: string;
  images?: string[];
  files?: QuickReplyFile[];
  category?: string;
  createdBy?: string;
}): Promise<string> {
  const result = await adminMutation<{ id: string }[]>({
    table: 'chat_quick_replies',
    operation: 'insert',
    data: {
      title: data.title,
      content: data.content,
      image_url: data.images?.[0] || null,
      images: data.images || [],
      files: data.files || [],
      category: data.category || 'general',
      created_by: data.createdBy || null,
    },
    options: { select: 'id', single: true },
  });
  return (result as any).id;
}

export async function updateQuickReply(id: string, data: {
  title?: string;
  content?: string;
  images?: string[];
  files?: QuickReplyFile[];
}): Promise<void> {
  const updateData: any = {};
  if (data.files !== undefined) updateData.files = data.files;
  if (data.title !== undefined) updateData.title = data.title;
  if (data.content !== undefined) updateData.content = data.content;
  if (data.images !== undefined) {
    updateData.images = data.images;
    updateData.image_url = data.images[0] || null;
  }
  await adminMutation({
    table: 'chat_quick_replies',
    operation: 'update',
    data: updateData,
    match: { id },
  });
}

export async function deleteQuickReply(id: string): Promise<void> {
  await adminMutation({
    table: 'chat_quick_replies',
    operation: 'update',
    data: { is_active: false },
    match: { id },
  });
}

// === Unread Count (for sidebar badge) ===

export async function getTotalUnreadCount(): Promise<number> {
  const supabase = getClient();
  const { data, error } = await (supabase as any)
    .from('chat_conversations')
    .select('unread_count')
    .gt('unread_count', 0)
    .limit(200);
  if (error) return 0;
  return (data || []).reduce((sum: number, row: any) => sum + (row.unread_count || 0), 0);
}

// === รอคำตอบจากผู้ปกครอง (pending items) ===

function mapPendingItem(row: any): ChatPendingItem {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    topic: row.topic,
    dueDate: row.due_date || undefined,
    status: row.status,
    sourceMessageId: row.source_message_id || undefined,
    createdByName: row.created_by_name || undefined,
    createdAt: new Date(row.created_at),
    closedAt: row.closed_at ? new Date(row.closed_at) : undefined,
    closedByName: row.closed_by_name || undefined,
    closeNote: row.close_note || undefined,
  };
}

/** Every item of a conversation (open + history), newest first */
export async function getPendingItems(conversationId: string): Promise<ChatPendingItem[]> {
  const supabase = getClient();
  const { data, error } = await (supabase as any)
    .from('chat_pending_items')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []).map(mapPendingItem);
}

export async function createPendingItem(data: {
  conversationId: string;
  topic: string;
  dueDate?: string;
  sourceMessageId?: string;
}): Promise<ChatPendingItem> {
  const res = await authFetch('/api/admin/chat/pending-items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');
  return mapPendingItem(json.item);
}

export async function setPendingItemStatus(
  id: string,
  status: 'open' | 'done' | 'cancelled',
  closeNote?: string
): Promise<ChatPendingItem> {
  const res = await authFetch('/api/admin/chat/pending-items', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, status, closeNote }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');
  return mapPendingItem(json.item);
}

/** Conversations with at least one open item — for the "รอคำตอบ" filter (whole DB) */
export async function getConversationsWithPending(limit = 200): Promise<ChatConversation[]> {
  const supabase = getClient();
  const { data, error } = await (supabase as any)
    .from('chat_conversations')
    .select('*, chat_contacts(id, display_name, avatar_url, phone, parent_id, tags, branch_ids), chat_channels(id, type, name)')
    .gt('open_pending_count', 0)
    .order('oldest_pending_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data || []).map(mapConversation);
}

// === กรวยขาย + แหล่งโฆษณา (funnel) ===

/** Stage + ad source for the given chats (RPC get_chat_funnel, staff-checked in SQL) */
export async function getChatFunnel(conversationIds: string[]): Promise<Record<string, ChatFunnelInfo>> {
  if (conversationIds.length === 0) return {};
  const supabase = getClient();
  const { data, error } = await (supabase as any).rpc('get_chat_funnel', { p_conversation_ids: conversationIds });
  if (error) throw error;
  const out: Record<string, ChatFunnelInfo> = {};
  for (const row of (data || []) as ChatFunnelInfo[]) {
    out[row.conversationId] = { ...row, interestSubjectIds: row.interestSubjectIds || [] };
  }
  return out;
}

/** Chats in a stage and/or from a campaign — whole DB (list filters) */
export async function getConversationsByFunnel(filter: { stage?: string | null; campaign?: string | null }, limit = 300): Promise<ChatConversation[]> {
  const supabase = getClient();
  const { data: ids, error } = await (supabase as any).rpc('get_chat_funnel_ids', {
    p_stage: filter.stage || null,
    p_campaign: filter.campaign || null,
    p_limit: limit,
  });
  if (error) throw error;
  return getConversationsByIds((ids || []) as string[]);
}

export async function getConversationsByIds(ids: string[]): Promise<ChatConversation[]> {
  if (ids.length === 0) return [];
  const supabase = getClient();
  const out: ChatConversation[] = [];
  // PostgREST URL length — fetch in chunks
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await (supabase as any)
      .from('chat_conversations')
      .select('*, chat_contacts(id, display_name, avatar_url, phone, parent_id, tags, branch_ids), chat_channels(id, type, name)')
      .in('id', ids.slice(i, i + 100));
    if (error) throw error;
    out.push(...(data || []).map(mapConversation));
  }
  return out;
}

export async function getChatAdCampaigns(): Promise<{ name: string; chats: number }[]> {
  const supabase = getClient();
  const { data, error } = await (supabase as any).rpc('get_chat_ad_campaigns');
  if (error) throw error;
  return data || [];
}

/** Admin-set part of the funnel: สนใจคอร์ส (+subjects) / ไม่สนใจ / ติดต่อไม่ได้ / null = clear */
export async function setChatFunnelManual(
  conversationId: string,
  manual: FunnelManual | null,
  subjectIds?: string[]
): Promise<void> {
  const res = await authFetch('/api/admin/chat/funnel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId, manual, subjectIds }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'บันทึกไม่สำเร็จ');
  }
}
