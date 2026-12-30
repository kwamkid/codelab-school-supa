'use client';

import { useRef, useState } from 'react';
import { MessageSquare, ChevronLeft, User, UserRound, BookOpen, GraduationCap, Phone, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ChatConversation, ChatMessage, ChatPendingItem, Branch } from '@/types/models';
import type { OutboundPart } from '@/lib/chat/outbound-parts';
import type { QuickReplyVarContext } from '@/lib/chat/quick-reply-vars';
import { PendingStrip, type AddPendingFn, type SetPendingStatusFn } from './pending-items';
import { AdReferralCard, FunnelPill } from './funnel-panel';
import type { ChatFunnelInfo } from '@/lib/chat/funnel';
import { ChannelIcon } from './channel-icon';
import { chatPlatformBrand } from '@/lib/chat/platform-brand';
import { MessageList } from './message-list';
import { MessageInput, type MessageInputHandle } from './message-input';
import { Tooltip } from '@/components/ui/tooltip';
import { BranchBadge } from '@/components/ui/branch-badge';

interface MessageAreaProps {
  conversation: ChatConversation | null;
  messages: ChatMessage[];
  loading: boolean;
  onSendParts: (parts: OutboundPart[]) => void;
  varContext?: QuickReplyVarContext;
  /** funnel stage + ad source of this chat */
  funnel?: ChatFunnelInfo;
  /** "รอคำตอบจากผู้ปกครอง" items of this room */
  pendingItems?: ChatPendingItem[];
  onAddPending?: AddPendingFn;
  onSetPendingStatus?: SetPendingStatusFn;
  branches?: Branch[];
  /** family's phone (linked parent, else the contact's own) → call button in the phone header */
  phone?: string;
  /** Mobile: go back to conversation list */
  onBack?: () => void;
  /** Mobile: toggle action panel */
  onTogglePanel?: () => void;
  /** Load older messages */
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  /** Open trial booking form in panel */
  onTrialBooking?: () => void;
  /** Open enrollment form in panel */
  onEnrollment?: () => void;
}

const TAG_COLORS: Record<string, string> = {
  'สนใจเรียน': 'bg-green-100 text-green-700',
  'รอติดตาม': 'bg-yellow-100 text-yellow-700',
  'ทดลองเรียน': 'bg-blue-100 text-blue-700',
  'ลงทะเบียน': 'bg-purple-100 text-purple-700',
  'ลูกค้าเก่า': 'bg-gray-100 text-gray-600',
  'VIP': 'bg-amber-100 text-amber-700',
};

export default function MessageArea({
  conversation,
  messages,
  loading,
  onSendParts,
  varContext,
  funnel,
  pendingItems = [],
  onAddPending,
  onSetPendingStatus,
  branches,
  phone,
  onBack,
  onTogglePanel,
  hasMore,
  loadingMore,
  onLoadMore,
  onTrialBooking,
  onEnrollment,
}: MessageAreaProps) {
  const inputRef = useRef<MessageInputHandle>(null);
  // drag & drop files anywhere in the room → composer attachments
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const hasFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types || []).includes('Files');

  // Empty state
  if (!conversation) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500 chat-ground lg:bg-gray-50 lg:dark:bg-slate-900">
        <MessageSquare className="w-16 h-16 mb-4 stroke-1" />
        <p className="text-base">เลือกแชทเพื่อเริ่มสนทนา</p>
      </div>
    );
  }

  const contact = conversation.contact;
  const channel = conversation.channel;
  const displayName = contact?.displayName || 'ไม่ทราบชื่อ';
  const tags = contact?.tags || [];
  const contactBranchIds = contact?.branchIds || [];
  const contactBranches = branches?.filter(b => contactBranchIds.includes(b.id)) || [];
  const hasBadges = tags.length > 0 || contactBranches.length > 0;

  return (
    <div
      className="relative flex flex-col h-full lg:bg-white lg:dark:bg-slate-800"
      onDragEnter={(e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth.current++; setDragging(true); }}
      onDragOver={(e) => { if (hasFiles(e)) e.preventDefault(); }}
      onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDragging(false); }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        inputRef.current?.addFiles(e.dataTransfer.files);
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-blue-400 bg-blue-50/90 dark:bg-slate-900/90 text-blue-600">
          <Upload className="w-10 h-10" />
          <p className="text-base font-medium">วางรูป วิดีโอ หรือไฟล์ PDF ที่นี่เพื่อแนบ</p>
        </div>
      )}
      {/* Phone app look: white head (back · who · call · info) + strip with status chips and the two actions */}
      <div className="chat-room-header shrink-0 bg-card lg:hidden">
        <div className="chat-head">
          {onBack && (
            <button type="button" onClick={onBack} aria-label="กลับ" className="chat-head-btn m-pressable md:hidden">
              <ChevronLeft />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold leading-6 text-foreground">{displayName}</h2>
            <p className="flex items-center gap-1.5 text-sm leading-5 text-muted-foreground">
              {channel && <ChannelIcon type={channel.type} size="sm" />}
              <span className="truncate">{chatPlatformBrand(channel?.type).label}{contact?.isGroup ? ' · กลุ่ม' : ''}</span>
            </p>
          </div>
          {phone && (
            <a href={`tel:${phone}`} aria-label={`โทรหา ${displayName}`} className="chat-head-btn m-pressable"><Phone /></a>
          )}
          {onTogglePanel && (
            <button type="button" onClick={onTogglePanel} aria-label="ข้อมูลลูกค้า" className="chat-head-btn m-pressable">
              <UserRound />
            </button>
          )}
        </div>
      </div>
      <div className="chat-room-bar lg:hidden">
        <div className="chip-row min-w-0 flex-1">
          <FunnelPill info={funnel} />
          {contactBranches.map((branch) => (
            <BranchBadge key={branch.id} branchId={branch.id} name={branch.name} />
          ))}
          {tags.map((tag) => (
            <span key={tag} className={cn('pill', TAG_COLORS[tag] || 'bg-gray-100 text-gray-600')}>{tag}</span>
          ))}
        </div>
        {onTrialBooking && (
          <button type="button" onClick={onTrialBooking} data-tone="aqua" className="tone-btn m-pressable gap-1.5">
            <BookOpen className="size-5" />จองทดลอง
          </button>
        )}
        {onEnrollment && (
          <button type="button" onClick={onEnrollment} data-tone="blue" aria-label="ลงทะเบียน" className="tone-btn m-pressable">
            <GraduationCap className="size-5" />
          </button>
        )}
      </div>

      {/* Desktop header */}
      {/* header in the platform colour (aoocommerce ChatRoomHeader) — tells at a glance which channel you answer on */}
      <div
        className="hidden lg:block chat-head-brand px-3 py-2.5"
        style={{ ['--chat-brand' as string]: chatPlatformBrand(channel?.type).color }}
      >
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <h2 className="text-base font-semibold text-white truncate">
              {displayName}
            </h2>
            {channel && (
              <ChannelIcon type={channel.type} size="sm" className="ring-2 ring-white bg-white" />
            )}
            <FunnelPill info={funnel} className="shrink-0" />
          </div>

          {/* Quick action buttons */}
          {/* Hidden at 2xl: the persistent info panel already shows these actions */}
          {onTrialBooking && (
            <Button variant="glass" size="sm" onClick={onTrialBooking} className="2xl:hidden shrink-0">
              <BookOpen className="w-4 h-4" />
              ทดลองเรียน
            </Button>
          )}
          {onEnrollment && (
            <Button variant="glass" size="sm" onClick={onEnrollment} className="2xl:hidden shrink-0">
              <GraduationCap className="w-4 h-4" />
              ลงทะเบียน
            </Button>
          )}

          {/* below 2xl: toggle action panel */}
          {onTogglePanel && (
            <Tooltip label="ข้อมูลลูกค้า"><Button
              variant="glass"
              size="icon"
              onClick={onTogglePanel}
              aria-label="ข้อมูลลูกค้า"
              className="2xl:hidden shrink-0 size-9"
            >
              <User className="w-5 h-5" />
            </Button></Tooltip>
          )}
        </div>

        {/* Tags + Branch badges */}
        {hasBadges && (
          <div className="chip-row mt-1.5 flex-wrap overflow-visible">
            {contactBranches.map((branch) => (
              <BranchBadge key={branch.id} branchId={branch.id} name={branch.name} />
            ))}
            {tags.map((tag) => (
              <span
                key={tag}
                className={cn(
                  'pill',
                  TAG_COLORS[tag] || 'bg-gray-100 text-gray-600'
                )}
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <AdReferralCard key={conversation.id} info={funnel} />

      {/* Messages */}
      <MessageList
        messages={messages}
        loading={loading}
        channelId={conversation.channelId}
        contactAvatarUrl={contact?.avatarUrl}
        contactName={displayName}
        isGroup={!!contact?.isGroup}
        hasMore={hasMore}
        loadingMore={loadingMore}
        onLoadMore={onLoadMore}
        unreadCount={conversation.unreadCount || 0}
        pendingMessageIds={new Set(pendingItems.filter(p => p.status === 'open' && p.sourceMessageId).map(p => p.sourceMessageId!))}
        onMarkPending={onAddPending ? (m) => onAddPending(pendingTopicFrom(m), { sourceMessageId: m.id }) : undefined}
      />

      {onSetPendingStatus && (
        <PendingStrip items={pendingItems} messages={messages} onSetStatus={onSetPendingStatus} />
      )}

      {/* Input — never disabled, optimistic sending */}
      <MessageInput ref={inputRef} onSendParts={onSendParts} varContext={varContext} />
    </div>
  );
}

/** Topic for a "waiting for reply" item made from one of our messages */
function pendingTopicFrom(m: ChatMessage): string {
  if (m.content?.trim()) {
    const t = m.content.trim().replace(/\s+/g, ' ');
    return t.length > 120 ? `${t.slice(0, 120)}…` : t;
  }
  if (m.messageType === 'file') return `ไฟล์ ${m.metadata?.fileName || ''}`.trim();
  if (m.messageType === 'image') return 'รูปที่ส่งไป';
  return 'ข้อความที่ส่งไป';
}
