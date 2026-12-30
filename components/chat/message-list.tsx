'use client';

import { useRef, useEffect, useCallback, useState, useMemo } from 'react';
import { Loader2, ChevronDown, Hourglass } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { ChatMessage } from '@/types/models';
import { MessageBubble } from './message-bubble';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Lightbox } from '@/components/ui/lightbox';

interface MessageListProps {
  messages: ChatMessage[];
  loading: boolean;
  channelId?: string;
  /** Contact avatar URL for inbound messages (1:1 chats) */
  contactAvatarUrl?: string;
  /** Contact display name for avatar fallback */
  contactName?: string;
  /** Whether this is a group conversation */
  isGroup?: boolean;
  /** Whether there are older messages to load */
  hasMore?: boolean;
  /** Loading more older messages */
  loadingMore?: boolean;
  /** Callback to load older messages */
  onLoadMore?: () => void;
  /** Number of unread messages — used to scroll to first unread */
  unreadCount?: number;
  /** our messages that have an open "รอคำตอบ" item */
  pendingMessageIds?: Set<string>;
  /** hover action on our messages: "รอคำตอบเรื่องนี้" */
  onMarkPending?: (message: ChatMessage) => void;
}

function formatDateSeparator(date: Date): string {
  const d = date instanceof Date ? date : new Date(date as any);
  return d.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  });
}

function isSameDay(a: Date, b: Date): boolean {
  const da = a instanceof Date ? a : new Date(a as any);
  const db = b instanceof Date ? b : new Date(b as any);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function SenderAvatar({ url, name, onClickAvatar }: { url?: string; name?: string; onClickAvatar?: (url: string) => void }) {
  const [error, setError] = useState(false);
  return (
    <Avatar
      className={cn('w-9 h-9 shrink-0', url && !error && 'cursor-pointer hover:ring-2 hover:ring-blue-300 transition-shadow')}
      onClick={() => url && !error && onClickAvatar?.(url)}
    >
      {url && !error ? (
        <AvatarImage src={url} alt={name || ''} onError={() => setError(true)} />
      ) : null}
      <AvatarFallback className="text-sm bg-gray-200 text-gray-600 dark:bg-slate-600 dark:text-gray-300">
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export function MessageList({
  messages,
  loading,
  channelId,
  contactAvatarUrl,
  contactName,
  isGroup,
  hasMore,
  loadingMore,
  onLoadMore,
  unreadCount = 0,
  pendingMessageIds,
  onMarkPending,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const unreadMarkerRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [showScrollDown, setShowScrollDown] = useState(false);

  // Image lightbox state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Collect all image URLs from messages (resolve LINE proxy URLs)
  const imageUrls = useMemo(() => {
    return messages
      .filter((m) => m.messageType === 'image' && m.mediaUrl)
      .map((m) => {
        const url = m.mediaUrl!;
        if (url.includes('api-data.line.me') && channelId) {
          return `/api/admin/chat/media?url=${encodeURIComponent(url)}&channelId=${encodeURIComponent(channelId)}`;
        }
        return url;
      });
  }, [messages, channelId]);

  const handleClickImage = useCallback((url: string) => {
    const idx = imageUrls.indexOf(url);
    setLightboxIndex(idx >= 0 ? idx : 0);
  }, [imageUrls]);

  const lightboxOpen = lightboxIndex !== null && imageUrls.length > 0;

  // Scroll to bottom helper
  const scrollToBottom = useCallback((behavior?: string) => {
    if (scrollRef.current) {
      if (behavior === 'smooth') {
        scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
      } else {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }
  }, []);

  // Scroll to bottom on first render via ref callback on last element
  const lastMessageRef = useCallback((node: HTMLDivElement | null) => {
    if (node) {
      setTimeout(() => {
        if (unreadMarkerRef.current && prevMessageCountRef.current === 0) {
          unreadMarkerRef.current.scrollIntoView({ behavior: 'auto', block: 'center' });
        } else if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
      }, 100);
    }
  }, []);

  // Track message count changes for new messages
  useEffect(() => {
    if (messages.length === 0) {
      prevMessageCountRef.current = 0;
      return;
    }

    const isNewMessage = prevMessageCountRef.current > 0 && messages.length > prevMessageCountRef.current;
    prevMessageCountRef.current = messages.length;

    if (isNewMessage) {
      scrollToBottom('smooth');
    }
  }, [messages, scrollToBottom]);

  // Infinite scroll up + detect scroll position for floating button
  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const el = scrollRef.current;

    // Show "scroll to bottom" button when scrolled up more than 300px from bottom
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 300);

    // Load more older messages when near top
    if (hasMore && !loadingMore && onLoadMore && el.scrollTop < 100) {
      onLoadMore();
    }
  }, [hasMore, loadingMore, onLoadMore]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center chat-ground lg:bg-gray-50 lg:dark:bg-slate-900">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center chat-ground lg:bg-gray-50 lg:dark:bg-slate-900">
        <p className="text-base text-gray-400 dark:text-gray-500">ยังไม่มีข้อความ</p>
      </div>
    );
  }

  return (
    <>
      {/* Avatar lightbox */}
      {previewUrl && (
        <Lightbox images={previewUrl} onClose={() => setPreviewUrl(null)} />
      )}

      {/* Image lightbox with navigation */}
      {lightboxOpen && (
        <Lightbox
          images={imageUrls}
          index={lightboxIndex!}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}

      <div className="relative flex-1" data-ptr-ignore>
      <div
        ref={scrollRef}
        className="absolute inset-0 overflow-y-auto px-4 py-4 chat-ground lg:bg-gray-50 lg:dark:bg-slate-900"
        onScroll={handleScroll}
      >
        <div className="flex flex-col gap-0.5">
        {/* Load more indicator */}
        {loadingMore && (
          <div className="flex justify-center py-2">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        )}
        {hasMore && !loadingMore && (
          <button
            onClick={onLoadMore}
            className="text-sm text-blue-500 hover:text-blue-600 py-2 text-center"
          >
            โหลดข้อความเก่า
          </button>
        )}

        {messages.map((msg, index, arr) => {
          // Show unread marker before the first unread message
          const unreadStartIndex = unreadCount > 0 ? arr.length - unreadCount : -1;
          const showUnreadMarker = index === unreadStartIndex;
          const prevMsg = index > 0 ? messages[index - 1] : null;
          const showDateSeparator =
            !prevMsg || !isSameDay(prevMsg.createdAt, msg.createdAt);

          const isInbound = msg.direction === 'inbound';
          const isOutbound = msg.direction === 'outbound';

          // First message of a consecutive inbound group from same sender
          const isFirstInGroup = isInbound && (
            !prevMsg ||
            prevMsg.senderId !== msg.senderId ||
            prevMsg.direction !== 'inbound' ||
            showDateSeparator
          );

          // Show sender name on first message of group (for group chats)
          const showSenderName = isFirstInGroup;

          // Determine avatar URL — in groups use per-sender avatar, in 1:1 use contact avatar
          const avatarUrl = isGroup ? msg.senderAvatarUrl : contactAvatarUrl;
          const avatarName = isGroup ? msg.senderName : contactName;

          return (
            <div key={msg.id} className={cn(showDateSeparator ? 'mt-2' : '')}>
              {showUnreadMarker && (
                <div ref={unreadMarkerRef} className="flex items-center gap-2 py-2 my-2">
                  <div className="h-px flex-1 bg-red-300 dark:bg-red-500" />
                  <span className="text-sm text-red-500 dark:text-red-400 font-medium px-2">ข้อความใหม่</span>
                  <div className="h-px flex-1 bg-red-300 dark:bg-red-500" />
                </div>
              )}
              {showDateSeparator && (
                <div className="flex items-center justify-center py-3">
                  <div className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
                  <span className="px-3 text-sm text-muted-foreground lg:text-gray-400 lg:dark:text-gray-500">
                    {formatDateSeparator(msg.createdAt)}
                  </span>
                  <div className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
                </div>
              )}

              {isInbound ? (
                <div className={cn('flex gap-3 items-start', isFirstInGroup ? 'mt-3' : 'mt-0.5')}>
                  {/* Avatar — show on first message of group, spacer otherwise */}
                  <div className="w-9 shrink-0">
                    {isFirstInGroup && (
                      <SenderAvatar url={avatarUrl} name={avatarName} onClickAvatar={setPreviewUrl} />
                    )}
                  </div>
                  <MessageBubble
                    message={msg}
                    showSenderName={showSenderName}
                    channelId={channelId}
                    onClickImage={handleClickImage}
                  />
                </div>
              ) : (
                <div className={cn(
                  'group flex items-end justify-end gap-1.5',
                  isOutbound && prevMsg?.direction !== 'outbound' ? 'mt-3' : 'mt-0.5'
                )}>
                  {pendingMessageIds?.has(msg.id) ? (
                    <Tooltip label="รอคำตอบเรื่องนี้อยู่">
                      <span className="shrink-0 self-center text-amber-500"><Hourglass className="w-4 h-4" /></span>
                    </Tooltip>
                  ) : onMarkPending && !msg.id.startsWith('optimistic-') && msg.status !== 'failed' ? (
                    <button
                      type="button"
                      onClick={() => onMarkPending(msg)}
                      className="hidden md:inline-flex shrink-0 self-center items-center gap-1 rounded-full px-2 py-1 text-sm text-amber-700 bg-amber-50 hover:bg-amber-100 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                    >
                      <Hourglass className="w-3.5 h-3.5" /> รอคำตอบ
                    </button>
                  ) : null}
                  <MessageBubble
                    message={msg}
                    showSenderName={false}
                    channelId={channelId}
                    onClickImage={handleClickImage}
                  />
                </div>
              )}
            </div>
          );
        })}
        <div ref={lastMessageRef} />
      </div>
      </div>

      {/* Floating scroll-to-bottom button */}
      {showScrollDown && (
        <button
          onClick={() => scrollToBottom('smooth')}
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 px-4 py-2 rounded-full bg-white dark:bg-slate-700 shadow-lg border border-gray-200 dark:border-slate-600 flex items-center gap-1.5 hover:bg-gray-50 dark:hover:bg-slate-600 transition-all"
        >
          <ChevronDown className="w-4 h-4 text-gray-600 dark:text-gray-300" />
          <span className="text-sm text-gray-600 dark:text-gray-300">ข้อความล่าสุด</span>
        </button>
      )}
      </div>
    </>
  );
}
