// lib/services/chat-webhook.ts — Server-side webhook handler (uses createServiceClient)

import { notifyStaff } from '@/lib/server/staff-notify';
import { createServiceClient } from '@/lib/supabase/server';

// ---- Group pushes (owner 9 Dec 2026): a LINE group pings the team only when it calls us —
// @ our OA, @All, @ a teacher whose LINE is linked, or the words แอดมิน/admin. Everything else
// in a group stays silent (parents chatting among themselves).
type Mention = { type?: string; userId?: string; isSelf?: boolean };
const CALLS_ADMIN = /แอดมิน|แอดมิ้น|\badmin\b/i;

let staffLineCache: { at: number; ids: Set<string> } | null = null;
async function staffLineIds(): Promise<Set<string>> {
  if (staffLineCache && Date.now() - staffLineCache.at < 10 * 60_000) return staffLineCache.ids;
  const { data } = await (createServiceClient() as any)
    .from('teachers').select('line_user_id').eq('is_active', true).not('line_user_id', 'is', null);
  const ids = new Set<string>(
    (data || []).map((r: any) => r.line_user_id).filter((v: string) => /^U[0-9a-f]{32}$/.test(v)),
  );
  staffLineCache = { at: Date.now(), ids };
  return ids;
}

async function groupCallsUs(content: string | undefined, mentions: Mention[] | undefined): Promise<boolean> {
  if (content && CALLS_ADMIN.test(content)) return true;
  if (!mentions?.length) return false;
  if (mentions.some((m) => m.isSelf || m.type === 'all')) return true;
  const staff = await staffLineIds();
  return mentions.some((m) => m.userId && staff.has(m.userId));
}

/**
 * Find or create a chat contact by platform user ID.
 * For group chats, platformUserId = groupId, isGroup = true.
 */
export async function findOrCreateContact(
  channelId: string,
  platformUserId: string,
  displayName?: string,
  avatarUrl?: string,
  groupOptions?: {
    isGroup?: boolean;
    groupId?: string;
    memberCount?: number;
  }
): Promise<string> {
  const supabase = createServiceClient();

  // Try to find existing contact
  const { data: existing } = await (supabase as any)
    .from('chat_contacts')
    .select('id')
    .eq('channel_id', channelId)
    .eq('platform_user_id', platformUserId)
    .single();

  if (existing) {
    // Update display name / avatar / group info if changed
    const updateData: any = { updated_at: new Date().toISOString() };
    if (displayName) updateData.display_name = displayName;
    if (avatarUrl) updateData.avatar_url = avatarUrl;
    if (groupOptions?.isGroup) {
      updateData.is_group = true;
      if (groupOptions.groupId) updateData.group_id = groupOptions.groupId;
    }
    if (groupOptions?.memberCount) updateData.member_count = groupOptions.memberCount;
    await (supabase as any)
      .from('chat_contacts')
      .update(updateData)
      .eq('id', existing.id);
    return existing.id;
  }

  // Create new contact
  const insertData: any = {
    channel_id: channelId,
    platform_user_id: platformUserId,
    display_name: displayName || platformUserId,
    avatar_url: avatarUrl || null,
  };
  if (groupOptions?.isGroup) {
    insertData.is_group = true;
    insertData.group_id = groupOptions.groupId || platformUserId;
    insertData.member_count = groupOptions.memberCount || null;
  } else {
    // Auto-link to an existing parent that already registered with this LINE id.
    // (For FB/IG the PSID won't match any parent.line_user_id, so this is a no-op.)
    const { data: parentMatch } = await (supabase as any)
      .from('parents')
      .select('id')
      .eq('line_user_id', platformUserId)
      .limit(1)
      .maybeSingle();
    if (parentMatch?.id) insertData.parent_id = parentMatch.id;
  }

  const { data: newContact, error } = await (supabase as any)
    .from('chat_contacts')
    .insert(insertData)
    .select('id')
    .single();

  if (error) throw error;
  return newContact.id;
}

/**
 * Find or create a conversation for a contact.
 */
export async function findOrCreateConversation(
  channelId: string,
  contactId: string
): Promise<string> {
  const supabase = createServiceClient();

  const { data: existing } = await (supabase as any)
    .from('chat_conversations')
    .select('id')
    .eq('contact_id', contactId)
    .single();

  if (existing) return existing.id;

  const { data: newConv, error } = await (supabase as any)
    .from('chat_conversations')
    .insert({
      channel_id: channelId,
      contact_id: contactId,
      status: 'open',
      unread_count: 0,
    })
    .select('id')
    .single();

  if (error) throw error;
  return newConv.id;
}

/**
 * Process an inbound message from any channel (LINE, FB, IG).
 * Called by webhook handlers.
 */
export async function processInboundMessage(params: {
  channelId: string;
  platformUserId: string;
  senderName?: string;
  senderAvatar?: string;
  senderAvatarUrl?: string;
  messageType: string;
  content?: string;
  mediaUrl?: string;
  platformMessageId?: string;
  metadata?: Record<string, any>;
  // Group-specific
  isGroup?: boolean;
  groupId?: string;
  groupName?: string;
  groupAvatarUrl?: string;
  memberCount?: number;
  senderId?: string;
}): Promise<void> {
  const supabase = createServiceClient();
  const now = new Date().toISOString();

  // 1. Find or create contact (for groups, the contact is the group itself)
  const contactDisplayName = params.isGroup ? params.groupName : params.senderName;
  const contactAvatar = params.isGroup ? params.groupAvatarUrl : params.senderAvatar;
  const contactId = await findOrCreateContact(
    params.channelId,
    params.platformUserId,
    contactDisplayName,
    contactAvatar,
    params.isGroup ? {
      isGroup: true,
      groupId: params.groupId,
      memberCount: params.memberCount,
    } : undefined
  );

  // 2. Find or create conversation
  const conversationId = await findOrCreateConversation(params.channelId, contactId);

  // 3. Insert message
  const preview = params.content
    ? params.content.substring(0, 100)
    : params.messageType === 'image' ? '[รูปภาพ]'
    : params.messageType === 'sticker' ? '[สติกเกอร์]'
    : params.messageType === 'audio' ? '[เสียง]'
    : params.messageType === 'video' ? '[วิดีโอ]'
    : params.messageType === 'location' ? '[ตำแหน่ง]'
    : params.messageType === 'file' ? '[ไฟล์]'
    : `[${params.messageType}]`;

  const { error: insertError } = await (supabase as any)
    .from('chat_messages')
    .insert({
      conversation_id: conversationId,
      direction: 'inbound',
      sender_type: 'contact',
      sender_id: params.senderId || params.platformUserId,
      sender_name: params.senderName || null,
      sender_avatar_url: params.senderAvatarUrl || null,
      message_type: params.messageType,
      content: params.content || null,
      media_url: params.mediaUrl || null,
      platform_message_id: params.platformMessageId || null,
      metadata: params.metadata || {},
      status: 'delivered',
    });
  // Platform retried a webhook we already stored (unique platform_message_id) → nothing new
  if (insertError?.code === '23505') return;

  // 4. Update conversation counters
  // Use raw SQL via rpc or just update with increment
  const { data: conv } = await (supabase as any)
    .from('chat_conversations')
    .select('unread_count')
    .eq('id', conversationId)
    .single();

  await (supabase as any)
    .from('chat_conversations')
    .update({
      unread_count: (conv?.unread_count || 0) + 1,
      last_message_preview: preview,
      last_message_at: now,
      status: 'open', // reopen if resolved
      updated_at: now,
    })
    .eq('id', conversationId);

  // 5. Update contact last_message_at
  const { data: contactRow } = await (supabase as any)
    .from('chat_contacts')
    .update({ last_message_at: now, updated_at: now })
    .eq('id', contactId)
    .select('display_name, branch_ids')
    .single();

  // 6. Push to the office team's phones — 1:1 always, LINE groups only when they call us (groupCallsUs).
  // Webhook retries never get here (unique platform_message_id → returned above), so no old-message storms.
  if (!params.isGroup) {
    const who = contactRow?.display_name || params.senderName || 'ลูกค้า';
    await notifyStaff({
      branchIds: contactRow?.branch_ids || [],
      push: { title: `💬 ${who}`, body: preview, url: `/chat?c=${conversationId}`, tag: `chat-${conversationId}` },
    });
  } else if (await groupCallsUs(params.content, params.metadata?.mentions)) {
    const group = contactRow?.display_name || params.groupName || 'กลุ่ม LINE';
    await notifyStaff({
      branchIds: contactRow?.branch_ids || [],
      push: {
        title: `👥 ${group}`,
        body: params.senderName ? `${params.senderName}: ${preview}` : preview,
        url: `/chat?c=${conversationId}`,
        tag: `chat-${conversationId}`,
      },
    });
  }
}

/**
 * Get a chat channel by type and platform ID.
 */
export async function getChannelByPlatform(
  type: string,
  platformId?: string
): Promise<{ id: string; credentials: any } | null> {
  const supabase = createServiceClient();
  let query = (supabase as any)
    .from('chat_channels')
    .select('id, credentials, platform_id, platform_name, name')
    .eq('type', type)
    .eq('is_active', true);

  if (platformId) {
    query = query.eq('platform_id', platformId);
  }

  const { data } = await query.limit(1).single();
  return data || null;
}

/**
 * Get a chat channel by ID with full data.
 */
export async function getChannelById(
  channelId: string
): Promise<{ id: string; type: string; credentials: any; platform_id: string } | null> {
  const supabase = createServiceClient();
  const { data } = await (supabase as any)
    .from('chat_channels')
    .select('id, type, credentials, platform_id')
    .eq('id', channelId)
    .single();
  return data || null;
}

/**
 * Get conversation with contact info (server-side).
 */
export async function getConversationWithContact(
  conversationId: string
): Promise<{ conversation: any; contact: any; channel: any } | null> {
  const supabase = createServiceClient();
  const { data } = await (supabase as any)
    .from('chat_conversations')
    .select('*, chat_contacts(*), chat_channels(id, type, credentials, platform_id)')
    .eq('id', conversationId)
    .single();

  if (!data) return null;

  return {
    conversation: data,
    contact: data.chat_contacts,
    channel: data.chat_channels,
  };
}

/**
 * Insert an outbound message and update conversation.
 */
export async function insertOutboundMessage(params: {
  conversationId: string;
  senderId: string;
  senderName: string;
  messageType: string;
  content?: string;
  mediaUrl?: string;
  metadata?: Record<string, any>;
  platformMessageId?: string;
  status?: string;
  errorMessage?: string;
  /** page echo = false: never overwrite a row we sent ourselves */
  mergeOnConflict?: boolean;
}): Promise<void> {
  const supabase = createServiceClient();
  const now = new Date().toISOString();

  const preview = params.content
    ? params.content.substring(0, 100)
    : params.messageType === 'image' ? '📷 รูปภาพ'
    : params.messageType === 'video' ? '🎬 วิดีโอ'
    : params.messageType === 'file' ? `📄 ${params.metadata?.fileName || 'ไฟล์'}`
    : `[${params.messageType}]`;

  const row = {
    conversation_id: params.conversationId,
    direction: 'outbound',
    sender_type: 'admin',
    sender_id: params.senderId,
    sender_name: params.senderName,
    message_type: params.messageType,
    content: params.content || null,
    media_url: params.mediaUrl || null,
    platform_message_id: params.platformMessageId || null,
    status: params.status || 'sent',
    error_message: params.errorMessage || null,
    metadata: params.metadata || {},
  };
  const { error: insertError } = await (supabase as any).from('chat_messages').insert(row);
  if (insertError?.code === '23505') {
    if (params.mergeOnConflict === false || !row.platform_message_id) return;
    // Same message already stored (aoocommerce pattern): the page echo of our own /chat send landed
    // first → merge our row into it (real admin as sender, keep the echo's created_at for thread order).
    // An echo arriving second is skipped in the FB webhook instead.
    await (supabase as any).from('chat_messages').update(row).eq('platform_message_id', row.platform_message_id);
    return;
  }

  await (supabase as any)
    .from('chat_conversations')
    .update({
      last_message_preview: preview,
      last_message_at: now,
      updated_at: now,
    })
    .eq('id', params.conversationId);
}
