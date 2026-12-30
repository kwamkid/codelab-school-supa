'use client';

import { cn } from '@/lib/utils';
import { ChatMessage } from '@/types/models';
import { FileIcon, Download, Clock, AlertCircle } from 'lucide-react';

interface MessageBubbleProps {
  message: ChatMessage;
  showSenderName?: boolean;
  channelId?: string;
  onClickImage?: (url: string) => void;
}

function formatMessageTime(date: Date): string {
  const d = date instanceof Date ? date : new Date(date as any);
  return d.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Bangkok',
  });
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Resolve media URL — LINE content URLs need proxy, others pass through */
function resolveMediaUrl(url: string | undefined, channelId?: string): string | undefined {
  if (!url) return undefined;
  if (url.includes('api-data.line.me') && channelId) {
    return `/api/admin/chat/media?url=${encodeURIComponent(url)}&channelId=${encodeURIComponent(channelId)}`;
  }
  return url;
}

/** Build LINE sticker image URL from packageId + stickerId */
function getStickerUrl(metadata?: Record<string, any>): string | undefined {
  if (!metadata?.packageId || !metadata?.stickerId) return undefined;
  return `https://stickershop.line-scdn.net/stickershop/v1/sticker/${metadata.stickerId}/iPhone/sticker.png`;
}

export function MessageBubble({ message, showSenderName = false, channelId, onClickImage }: MessageBubbleProps) {
  const isInbound = message.direction === 'inbound';
  const isOutbound = message.direction === 'outbound';
  const isSystem = message.senderType === 'system';
  const mediaUrl = resolveMediaUrl(message.mediaUrl, channelId);
  const time = formatMessageTime(message.createdAt);
  const isPending = message.status === 'pending';
  const isFailed = message.status === 'failed';

  // System messages
  if (isSystem) {
    return (
      <div className="flex justify-center py-1">
        <span className="px-3 py-1 rounded-full bg-gray-100 dark:bg-slate-700 text-gray-500 dark:text-gray-400 text-sm">
          {message.content}
        </span>
      </div>
    );
  }

  // Shared timestamp element — displayed beside the bubble
  const timeEl = (
    <div className={cn(
      'flex items-center gap-0.5 shrink-0 self-end pb-1',
      isOutbound && 'flex-row-reverse'
    )}>
      <span className="text-sm leading-none text-muted-foreground lg:text-gray-400 lg:dark:text-gray-500 whitespace-nowrap">
        {time}
      </span>
      {isPending && <Clock className="w-3 h-3 text-gray-400" />}
      {isFailed && <AlertCircle className="w-4 h-4 text-red-600 lg:w-3 lg:h-3 lg:text-red-400" />}
    </div>
  );

  // Sender name (for inbound group messages)
  const senderNameEl = isInbound && showSenderName && message.senderName ? (
    <span className="text-sm text-gray-500 dark:text-gray-400 mb-0.5 ml-1">{message.senderName}</span>
  ) : null;

  // Outer wrapper classes
  const wrapperCls = cn(
    'flex flex-col max-w-[70vw] md:max-w-[min(65vw,400px)]',
    isOutbound ? 'ml-auto items-end' : 'items-start'
  );

  // Inner content row: [bubble][time] for inbound, [time][bubble] for outbound
  const rowCls = cn('flex items-end gap-1.5', isOutbound && 'flex-row-reverse');

  // ── Image ──
  if (message.messageType === 'image' && mediaUrl) {
    return (
      <div className={wrapperCls}>
        {senderNameEl}
        <div className={rowCls}>
          <button
            type="button"
            onClick={() => onClickImage?.(mediaUrl)}
            className={cn(
              'block rounded-2xl overflow-hidden cursor-pointer',
              isOutbound ? 'rounded-br-md' : 'rounded-bl-md'
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={mediaUrl}
              alt="รูปภาพ"
              className="max-w-full max-h-[300px] h-auto rounded-2xl object-cover"
              loading="lazy"
            />
          </button>
          {timeEl}
        </div>
      </div>
    );
  }

  // ── Video ──
  if (message.messageType === 'video' && mediaUrl) {
    return (
      <div className={wrapperCls}>
        {senderNameEl}
        <div className={rowCls}>
          <div className={cn('rounded-2xl overflow-hidden', isOutbound ? 'rounded-br-md' : 'rounded-bl-md')}>
            <video
              src={mediaUrl}
              controls
              preload="none"
              className="max-w-full h-auto rounded-2xl"
              poster=""
            >
              <a href={mediaUrl} target="_blank" rel="noopener noreferrer">ดูวิดีโอ</a>
            </video>
          </div>
          {timeEl}
        </div>
      </div>
    );
  }

  // ── Audio ──
  if (message.messageType === 'audio' && mediaUrl) {
    return (
      <div className={wrapperCls}>
        {senderNameEl}
        <div className={rowCls}>
          <div className={cn(
            'px-3 py-2 rounded-2xl',
            isInbound && 'chat-bubble-in lg:bg-gray-100 lg:dark:bg-slate-700 rounded-bl-md',
            isOutbound && 'chat-bubble-out lg:bg-blue-500 rounded-br-md',
          )}>
            <audio src={mediaUrl} controls preload="none" className="max-w-full h-8" />
          </div>
          {timeEl}
        </div>
      </div>
    );
  }

  // ── File ──
  if (message.messageType === 'file' && mediaUrl) {
    const fileName = message.mediaMetadata?.fileName || message.metadata?.fileName || 'ไฟล์';
    const fileSize = message.mediaMetadata?.fileSize || message.metadata?.fileSize;
    return (
      <div className={wrapperCls}>
        {senderNameEl}
        <div className={rowCls}>
          <a
            href={mediaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              'flex items-center gap-3 px-3 py-2 md:px-4 md:py-2.5 rounded-2xl no-underline',
              isInbound && 'chat-bubble-in lg:bg-gray-100 lg:dark:bg-slate-700 rounded-bl-md',
              isOutbound && 'chat-bubble-out lg:bg-blue-500 rounded-br-md',
            )}
          >
            <FileIcon className={cn('w-5 h-5 shrink-0', isOutbound ? 'text-muted-foreground lg:text-white/80' : 'text-gray-400')} />
            <div className="flex-1 min-w-0">
              <p className={cn('text-sm font-medium truncate', isOutbound ? 'text-foreground lg:text-white' : 'text-gray-900 dark:text-white')}>
                {fileName}
              </p>
              {fileSize && (
                <p className={cn('text-sm', isOutbound ? 'text-muted-foreground lg:text-white/70' : 'text-muted-foreground lg:text-gray-400 lg:dark:text-gray-500')}>
                  {formatFileSize(fileSize)}
                </p>
              )}
            </div>
            <Download className={cn('w-4 h-4 shrink-0', isOutbound ? 'text-muted-foreground lg:text-white/80' : 'text-gray-400')} />
          </a>
          {timeEl}
        </div>
      </div>
    );
  }

  // ── Sticker ──
  if (message.messageType === 'sticker') {
    const stickerUrl = getStickerUrl(message.metadata) || resolveMediaUrl(message.mediaUrl, channelId) || message.metadata?.stickerImageUrl;
    return (
      <div className={cn('flex flex-col max-w-[200px]', isOutbound ? 'ml-auto items-end' : 'items-start')}>
        {senderNameEl}
        <div className={rowCls}>
          {stickerUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={stickerUrl} alt="สติกเกอร์" className="w-24 h-24 object-contain" loading="lazy" />
          ) : (
            <div className="text-4xl p-2">
              {message.content || '🏷️'}
            </div>
          )}
          {timeEl}
        </div>
      </div>
    );
  }

  // ── Text (default) ──
  return (
    <div className={wrapperCls}>
      {senderNameEl}
      <div className={rowCls}>
        <div
          className={cn(
            'px-3.5 py-2 md:px-4 md:py-2.5 rounded-2xl text-base whitespace-pre-wrap break-words min-w-0 font-[family-name:var(--font-chat)]',
            isInbound && 'chat-bubble-in lg:bg-gray-100 lg:dark:bg-slate-700 lg:text-gray-900 lg:dark:text-white rounded-bl-md',
            isOutbound && !isFailed && 'chat-bubble-out lg:bg-blue-500 lg:text-white rounded-br-md',
            isOutbound && isFailed && 'bg-red-600 lg:bg-red-400 text-white rounded-br-md',
            isPending && 'opacity-70'
          )}
        >
          {message.content}
        </div>
        {timeEl}
      </div>
    </div>
  );
}
