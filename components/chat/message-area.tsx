'use client';

import { useRef, useState } from 'react';
import { MessageSquare, ArrowLeft, User, BookOpen, GraduationCap, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ChatConversation, ChatMessage, ChatPendingItem, Branch } from '@/types/models';
import type { OutboundPart } from '@/lib/chat/outbound-parts';
import type { QuickReplyVarContext } from '@/lib/chat/quick-reply-vars';
import { PendingStrip, type AddPendingFn, type SetPendingStatusFn } from './pending-items';
import { AdReferralCard, FunnelPill } from './funnel-panel';
import type { ChatFunnelInfo } from '@/lib/chat/funnel';
import { ChannelIcon } from './channel-icon';
import { MessageList } from './message-list';
import { MessageInput, type MessageInputHandle } from './message-input';
import { Tooltip } from '@/components/ui/tooltip';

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
      <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-slate-900">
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
      className="relative flex flex-col h-full bg-white dark:bg-slate-800"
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
      {/* Header */}
      <div className="chat-room-header px-3 py-2.5 border-b dark:border-slate-700 bg-white dark:bg-slate-800">
        <div className="flex items-center gap-2">
          {/* Mobile back button */}
          {onBack && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onBack}
              className="md:hidden shrink-0 -ml-1"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
          )}

          <div className="flex items-center gap-2 flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900 dark:text-white truncate">
              {displayName}
            </h2>
            {channel && (
              <ChannelIcon type={channel.type} size="sm" />
            )}
            <FunnelPill info={funnel} className="shrink-0" />
          </div>

          {/* Quick action buttons */}
          {/* Hidden at 2xl: the persistent info panel already shows these actions */}
          {onTrialBooking && (
            <>
              {/* phone: bare icon, same size as the profile icon (owner 8 Dec 2026) */}
              <Tooltip label="จองทดลองเรียน"><Button
                variant="bare" size="icon" onClick={onTrialBooking} aria-label="จองทดลองเรียน"
                className="sm:hidden shrink-0 w-9 text-orange-600 dark:text-orange-400"
              >
                <BookOpen className="w-5 h-5" />
              </Button></Tooltip>
              <button
                onClick={onTrialBooking}
                className="hidden sm:flex 2xl:hidden shrink-0 items-center gap-1 px-2 py-1 rounded-full text-sm font-medium bg-orange-100 text-orange-700 hover:bg-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:hover:bg-orange-900/50 transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                ทดลองเรียน
              </button>
            </>
          )}
          {onEnrollment && (
            <>
              <Tooltip label="ลงทะเบียน"><Button
                variant="bare" size="icon" onClick={onEnrollment} aria-label="ลงทะเบียน"
                className="sm:hidden shrink-0 w-9 text-blue-600 dark:text-blue-400"
              >
                <GraduationCap className="w-5 h-5" />
              </Button></Tooltip>
              <button
                onClick={onEnrollment}
                className="hidden sm:flex 2xl:hidden shrink-0 items-center gap-1 px-2 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:hover:bg-blue-900/50 transition-colors"
              >
                <GraduationCap className="w-4 h-4" />
                ลงทะเบียน
              </button>
            </>
          )}

          {/* Mobile: toggle action panel */}
          {onTogglePanel && (
            <Tooltip label="ข้อมูลลูกค้า"><Button
              variant="bare"
              size="icon"
              onClick={onTogglePanel}
              aria-label="ข้อมูลลูกค้า"
              className="2xl:hidden shrink-0 w-9 text-gray-700 dark:text-gray-200"
            >
              <User className="w-5 h-5" />
            </Button></Tooltip>
          )}
        </div>

        {/* Tags + Branch badges */}
        {hasBadges && (
          <div className="chip-row mt-1.5 md:flex-wrap md:overflow-visible">
            {contactBranches.map((branch) => (
              <span
                key={branch.id}
                className="pill bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
              >
                {branch.name}
              </span>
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
