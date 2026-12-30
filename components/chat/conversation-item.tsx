'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Pill } from '@/components/ui/pill';
import { ChatConversation, Branch } from '@/types/models';
import { ChannelIcon } from './channel-icon';
import { FunnelPill, AdBadge } from './funnel-panel';
import type { ChatFunnelInfo } from '@/lib/chat/funnel';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { LinkIcon, Users, Hourglass } from 'lucide-react';
import { BranchBadge } from '@/components/ui/branch-badge';

interface ConversationItemProps {
  conversation: ChatConversation;
  isActive: boolean;
  onClick: () => void;
  /** pointer rests on the row → warm the message cache before the click */
  onHover?: () => void;
  branches?: Branch[];
  /** funnel stage + ad source */
  funnel?: ChatFunnelInfo;
}

function formatRelativeTime(date: Date): string {
  const now = new Date();
  const d = date instanceof Date ? date : new Date(date);
  const diff = now.getTime() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'ตอนนี้';
  if (mins < 60) return `${mins} นาที`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ชม.`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'เมื่อวาน';
  return `${days} วัน`;
}

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const TAG_COLORS: Record<string, string> = {
  'สนใจเรียน': 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  'รอติดตาม': 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  'ทดลองเรียน': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'ลงทะเบียน': 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  'ลูกค้าเก่า': 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  'VIP': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
};

function getTagColor(tag: string): string {
  return TAG_COLORS[tag] || 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300';
}

export function ConversationItem({ conversation, isActive, onClick, onHover, branches, funnel }: ConversationItemProps) {
  const contact = conversation.contact;
  const channel = conversation.channel;
  const displayName = contact?.displayName || 'ไม่ทราบชื่อ';
  const lastMessage = conversation.lastMessagePreview || '';
  const lastMessageAt = conversation.lastMessageAt;
  const tags = contact?.tags || [];
  const isLinked = !!contact?.parentId;
  const isGroup = !!contact?.isGroup;
  const [avatarError, setAvatarError] = useState(false);
  const contactBranches = branches?.filter(b => contact?.branchIds?.includes(b.id)) || [];

  return (
    <button
      onClick={onClick}
      onMouseEnter={onHover}
      className={cn(
        'chat-row press-flat w-full flex items-start gap-3 lg:px-4 lg:py-3 text-left transition-colors',
        'hover:bg-gray-50 dark:hover:bg-slate-700/50',
        // selected room: clear tint + thick bar so it stands out in a long list
        isActive ? 'bg-blue-100 hover:bg-blue-100 dark:bg-blue-900/40 dark:hover:bg-blue-900/40 lg:border-l-4 lg:border-blue-600' : 'lg:border-l-4 lg:border-transparent'
      )}
    >
      {/* Avatar with channel icon overlay */}
      <div className="relative shrink-0 mt-0.5">
        <Avatar className="w-12 h-12 lg:w-11 lg:h-11">
          {contact?.avatarUrl && !avatarError ? (
            <AvatarImage
              src={contact.avatarUrl}
              alt={displayName}
              onError={() => setAvatarError(true)}
            />
          ) : null}
          <AvatarFallback className={cn(
            'text-base',
            isGroup
              ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300'
              : 'bg-gray-200 text-gray-600 dark:bg-slate-600 dark:text-gray-300'
          )}>
            {isGroup ? <Users className="w-5 h-5" /> : getInitials(displayName)}
          </AvatarFallback>
        </Avatar>
        {/* Channel icon badge */}
        {channel && (
          <div className="absolute -bottom-0.5 -right-0.5">
            <ChannelIcon type={channel.type} size="sm" />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={cn(
              'text-base truncate',
              conversation.unreadCount > 0
                ? 'font-semibold text-gray-900 dark:text-white'
                : 'font-medium text-gray-700 dark:text-gray-300'
            )}>
              {displayName}
            </span>
            {isGroup && (
              <span className="px-1 py-0.5 rounded text-sm lg:text-[9px] leading-none font-medium bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300 shrink-0">
                กลุ่ม
              </span>
            )}
            {isLinked && (
              <LinkIcon className="w-3 h-3 text-green-500 shrink-0" />
            )}
          </div>
          {lastMessageAt && (
            <span className={cn(
              'text-sm shrink-0 lg:font-normal lg:text-gray-400 lg:dark:text-gray-500',
              conversation.unreadCount > 0 ? 'font-semibold text-red-600 dark:text-red-400' : 'text-muted-foreground'
            )}>
              {formatRelativeTime(lastMessageAt instanceof Date ? lastMessageAt : new Date(lastMessageAt as any))}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 mt-1">
          <p className={cn(
            'text-base lg:text-sm truncate font-[family-name:var(--font-chat)]',
            conversation.unreadCount > 0
              ? 'text-foreground lg:text-gray-700 lg:dark:text-gray-300'
              : 'text-muted-foreground lg:text-gray-400 lg:dark:text-gray-500'
          )}>
            {lastMessage || '\u00a0'}
          </p>
          {conversation.unreadCount > 0 && (
            <span className="flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-red-500 text-white text-sm font-semibold shrink-0">
              {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
            </span>
          )}
        </div>
        {/* ONE line of compact chips: stage · waiting · ad · branches · tags — scrolls sideways if long */}
        {((funnel && (funnel.stage !== 'new' || funnel.adCampaign || funnel.adName)) ||
          (conversation.openPendingCount || 0) > 0 || contactBranches.length > 0 || tags.length > 0) && (
          <div className="chip-row mt-1.5">
            <FunnelPill info={funnel} size="sm" />
            {(conversation.openPendingCount || 0) > 0 && (
              <Pill tone="amber" size="sm">
                <Hourglass className="w-3.5 h-3.5" />
                รอตอบ {conversation.openPendingCount}
                {conversation.oldestPendingAt && ` · ${waitedLabel(conversation.oldestPendingAt)}`}
              </Pill>
            )}
            <AdBadge info={funnel} size="sm" />
            {contactBranches.map((branch) => (
              <BranchBadge key={branch.id} branchId={branch.id} name={branch.name} size="sm" />
            ))}
            {tags.map((tag) => (
              <Pill key={tag} size="sm" className={getTagColor(tag)}>{tag}</Pill>
            ))}
          </div>
        )}
      </div>
    </button>
  );
}

/** how long the oldest open item has waited */
function waitedLabel(d: Date): string {
  const hrs = Math.floor((Date.now() - new Date(d).getTime()) / 3600000);
  if (hrs < 1) return 'เพิ่งถาม';
  if (hrs < 24) return `${hrs} ชม.`;
  return `${Math.floor(hrs / 24)} วัน`;
}
