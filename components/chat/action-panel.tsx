'use client';

import { useState, ReactNode } from 'react';
import { AdSourceList } from '@/components/shared/ad-source';
import { Phone, Mail, Tag, Link as LinkIcon, BookOpen, GraduationCap, ArrowLeft, MapPin, UserCheck, Unlink, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { ParentBadge } from '@/components/ui/parent-badge';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { PanelSection, PanelEmpty } from '@/components/ui/panel-section';
import { TagPicker } from '@/components/ui/tag-picker';
import { CheckListPopover } from '@/components/ui/check-list-popover';
import { ChatConversation, ChatMessage, ChatPendingItem, Branch } from '@/types/models';
import { PendingItemsCard, type AddPendingFn, type SetPendingStatusFn } from './pending-items';
import { FunnelCard } from './funnel-panel';
import type { ChatFunnelInfo, FunnelManual } from '@/lib/chat/funnel';
import { formatDate } from '@/lib/utils';
import { School, CalendarDays } from 'lucide-react';
import { ChannelIcon } from './channel-icon';
import { Lightbox } from '@/components/ui/lightbox';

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

type PanelView = 'info' | 'trial' | 'enrollment';

interface ActionPanelProps {
  conversation: ChatConversation | null;
  branches: Branch[];
  panelView?: PanelView;
  onTrialBooking: () => void;
  onEnrollment: () => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onAddBranch: (branchId: string) => void;
  onRemoveBranch: (branchId: string) => void;
  onLinkParent: () => void;
  onUnlinkParent: () => void;
  onRefreshProfile?: () => Promise<void>;
  linkedParent?: LinkedParentInfo | null;
  /** "รอคำตอบจากผู้ปกครอง" */
  pendingItems?: ChatPendingItem[];
  messages?: ChatMessage[];
  onAddPending?: AddPendingFn;
  onSetPendingStatus?: SetPendingStatusFn;
  /** กรวยขาย */
  funnel?: ChatFunnelInfo;
  onSetFunnelManual?: (manual: FunnelManual | null, subjectIds?: string[]) => Promise<void>;
  onBack?: () => void;
  trialFormNode?: ReactNode;
  enrollFormNode?: ReactNode;
}

function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const channelLabels: Record<string, string> = {
  line: 'LINE',
  facebook: 'Facebook Messenger',
  instagram: 'Instagram',
};

const PRESET_TAGS = ['สนใจเรียน', 'รอติดตาม', 'ทดลองเรียน', 'ลงทะเบียน', 'ลูกค้าเก่า', 'VIP'];

const TAG_COLORS: Record<string, string> = {
  'สนใจเรียน': 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  'รอติดตาม': 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  'ทดลองเรียน': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'ลงทะเบียน': 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
  'ลูกค้าเก่า': 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  'VIP': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
};

function getTagColor(tag: string): string {
  return TAG_COLORS[tag] || 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300';
}

export default function ActionPanel({
  conversation,
  branches,
  panelView = 'info',
  onTrialBooking,
  onEnrollment,
  onAddTag,
  onRemoveTag,
  onAddBranch,
  onRemoveBranch,
  onLinkParent,
  onUnlinkParent,
  onRefreshProfile,
  linkedParent,
  pendingItems = [],
  messages = [],
  onAddPending,
  onSetPendingStatus,
  funnel,
  onSetFunnelManual,
  onBack,
  trialFormNode,
  enrollFormNode,
}: ActionPanelProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [showAvatarPreview, setShowAvatarPreview] = useState(false);

  if (!conversation) {
    return (
      <div className="flex items-center justify-center h-full text-gray-400 dark:text-gray-500">
        <p className="text-base">เลือกแชทเพื่อดูข้อมูล</p>
      </div>
    );
  }

  // ── Trial form view ──
  if (panelView === 'trial' && trialFormNode) {
    return (
      <div className="flex flex-col h-full bg-white dark:bg-slate-800">
        <div className="flex items-center gap-2 px-3 py-3 border-b dark:border-slate-700 shrink-0">
          {onBack && (
            <Button variant="ghost" size="icon" onClick={onBack} className="-ml-1">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          )}
          <BookOpen className="w-5 h-5 text-orange-500" />
          <span className="text-base font-semibold dark:text-white">จองทดลองเรียน</span>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {trialFormNode}
        </div>
      </div>
    );
  }

  // ── Enrollment form view ──
  if (panelView === 'enrollment' && enrollFormNode) {
    return (
      <div className="flex flex-col h-full bg-white dark:bg-slate-800">
        <div className="flex items-center gap-2 px-3 py-3 border-b dark:border-slate-700 shrink-0">
          {onBack && (
            <Button variant="ghost" size="icon" onClick={onBack} className="-ml-1">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          )}
          <GraduationCap className="w-5 h-5 text-blue-500" />
          <span className="text-base font-semibold dark:text-white">ลงทะเบียน</span>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {enrollFormNode}
        </div>
      </div>
    );
  }

  const contact = conversation.contact;
  const channel = conversation.channel;
  const displayName = contact?.displayName || 'ไม่ทราบชื่อ';
  const contactTags = contact?.tags || [];
  const contactBranchIds = contact?.branchIds || [];
  const contactBranches = branches.filter(b => contactBranchIds.includes(b.id));

  const suggestedTags = PRESET_TAGS.filter(t => !contactTags.includes(t));

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-white dark:bg-slate-800">
      {/* Mobile back header */}
      {onBack && (
        <div className="flex items-center gap-2 px-3 py-3 border-b dark:border-slate-700 2xl:hidden">
          <Button variant="ghost" size="icon" onClick={onBack} className="-ml-1">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <span className="text-base font-semibold dark:text-white">ข้อมูลลูกค้า</span>
        </div>
      )}

      {/* Avatar lightbox */}
      {showAvatarPreview && contact?.avatarUrl && (
        <Lightbox
          images={contact.avatarUrl}
          onClose={() => setShowAvatarPreview(false)}
        />
      )}

      {/* Contact profile */}
      <div className="flex flex-col items-center px-6 py-6 border-b dark:border-slate-700">
        <div className="relative">
          <Avatar
            className={cn('w-20 h-20 mb-3', contact?.avatarUrl && 'cursor-pointer hover:ring-2 hover:ring-blue-300 transition-shadow')}
            onClick={() => contact?.avatarUrl && setShowAvatarPreview(true)}
          >
            {contact?.avatarUrl ? (
              <AvatarImage src={contact.avatarUrl} alt={displayName} />
            ) : null}
            <AvatarFallback className="text-2xl bg-gray-200 text-gray-600 dark:bg-slate-600 dark:text-gray-300">
              {getInitials(displayName)}
            </AvatarFallback>
          </Avatar>
          {onRefreshProfile && (
            <Tooltip label="รีเฟรชโปรไฟล์"><button
              aria-label="รีเฟรชโปรไฟล์"
              onClick={async () => {
                setRefreshing(true);
                try { await onRefreshProfile(); } finally { setRefreshing(false); }
              }}
              disabled={refreshing}
              className="absolute -bottom-0.5 -right-0.5 p-1 rounded-full bg-white dark:bg-slate-700 border dark:border-slate-600 shadow-sm hover:bg-gray-50 dark:hover:bg-slate-600 disabled:opacity-50"
            >
              <RefreshCw className={cn('w-3.5 h-3.5 text-gray-500', refreshing && 'animate-spin')} />
            </button></Tooltip>
          )}
        </div>
        <h3 className="text-base font-semibold text-gray-900 dark:text-white text-center">
          {displayName}
        </h3>
        {channel && (
          <div className="flex items-center gap-1.5 mt-2">
            <ChannelIcon type={channel.type} size="sm" />
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {channelLabels[channel.type] || channel.type}
            </span>
          </div>
        )}
      </div>

      {onSetFunnelManual && <FunnelCard info={funnel} onSetManual={onSetFunnelManual} />}

      {onAddPending && onSetPendingStatus && (
        <PendingItemsCard items={pendingItems} messages={messages} onAdd={onAddPending} onSetStatus={onSetPendingStatus} />
      )}

      {/* Parent link section — kept next to the LINE/profile info */}
      <PanelSection icon={UserCheck} title="ผู้ปกครอง">
        {linkedParent ? (
          <div className="space-y-2">
            <div className="p-3 rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-base">
              <ParentBadge name={linkedParent.displayName} size="md" />
              {linkedParent.phone && (
                <p className="flex items-center gap-2 text-green-700 dark:text-green-400 mt-1">
                  <Phone className="w-4 h-4 shrink-0" />
                  {linkedParent.phone}
                </p>
              )}

              {linkedParent.students && linkedParent.students.length > 0 && (
                <div className="mt-3 space-y-3">
                  {linkedParent.students.map((s) => (
                    <div key={s.id} className="pt-3 border-t border-green-200/70 dark:border-green-800/70">
                      <p className="font-semibold text-gray-900 dark:text-gray-100">
                        {s.name}
                        {s.nickname && <span className="font-normal text-gray-600 dark:text-gray-300"> ({s.nickname})</span>}
                      </p>
                      {(s.schoolName || s.gradeLevel) && (
                        <p className="flex items-start gap-2 text-gray-700 dark:text-gray-300 mt-1">
                          <School className="w-4 h-4 shrink-0 mt-1 text-gray-500" />
                          <span>{[s.schoolName, s.gradeLevel].filter(Boolean).join(' · ')}</span>
                        </p>
                      )}
                      {s.enrollments && s.enrollments.length > 0 && (
                        <div className="mt-1 space-y-1">
                          {s.enrollments.map((en, i) => (
                            <p key={i} className="flex items-start gap-2 text-gray-700 dark:text-gray-300">
                              <CalendarDays className="w-4 h-4 shrink-0 mt-1 text-gray-500" />
                              <span>{en.className} · สมัคร {formatDate(en.enrolledAt)}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <Button
              variant="ghost"
              onClick={onUnlinkParent}
              className="text-red-500 hover:text-red-600 hover:bg-red-50 w-full"
            >
              <Unlink className="w-4 h-4" />
              ยกเลิกการผูก
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            onClick={onLinkParent}
            className="w-full text-base dark:border-slate-600"
          >
            <LinkIcon className="w-4 h-4" />
            เชื่อมกับผู้ปกครอง
          </Button>
        )}
      </PanelSection>

      {/* Contact details — only when the contact has its own phone/email
          (the linked parent's phone is already shown in the parent section above) */}
      {(contact?.phone || contact?.email) && (
        <div className="px-6 py-4 border-b dark:border-slate-700 space-y-3">
          {contact?.phone && (
            <div className="flex items-center gap-3 text-base">
              <Phone className="w-4 h-4 text-gray-400 shrink-0" />
              <span className="text-gray-700 dark:text-gray-300">{contact.phone}</span>
            </div>
          )}
          {contact?.email && (
            <div className="flex items-center gap-3 text-base">
              <Mail className="w-4 h-4 text-gray-400 shrink-0" />
              <span className="text-gray-700 dark:text-gray-300 break-all">{contact.email}</span>
            </div>
          )}
        </div>
      )}

      {/* มาจากโฆษณาไหน (ซ่อนเองถ้าไม่มี) */}
      <AdSourceList contactId={contact?.id} />

      {/* Tags — "+" opens a popover: type a new tag or pick a suggestion */}
      <PanelSection
        icon={Tag}
        title="แท็ก"
        action={<TagPicker suggestions={suggestedTags} onAdd={(t) => { if (!contactTags.includes(t)) onAddTag(t); }} />}
      >
        {contactTags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {contactTags.map((tag) => (
              <Pill key={tag} className={getTagColor(tag)} onRemove={() => onRemoveTag(tag)} removeLabel={`ลบแท็ก ${tag}`}>
                {tag}
              </Pill>
            ))}
          </div>
        ) : (
          <PanelEmpty>ยังไม่มีแท็ก</PanelEmpty>
        )}
      </PanelSection>

      {/* Branches — few options: tick them in a popover */}
      <PanelSection
        icon={MapPin}
        title="สาขา"
        action={branches.length > 0 && (
          <CheckListPopover
            label="เลือกสาขา"
            options={branches.map(b => ({ value: b.id, label: b.name }))}
            selected={contactBranchIds}
            onToggle={(id, checked) => (checked ? onAddBranch(id) : onRemoveBranch(id))}
          />
        )}
      >
        {contactBranches.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {contactBranches.map((branch) => (
              <Pill key={branch.id} tone="indigo" onRemove={() => onRemoveBranch(branch.id)} removeLabel={`เอาสาขา ${branch.name} ออก`}>
                {branch.name}
              </Pill>
            ))}
          </div>
        ) : (
          <PanelEmpty>ยังไม่ได้ระบุสาขา</PanelEmpty>
        )}
      </PanelSection>

      {/* Action buttons */}
      <div className="px-6 py-4 border-b dark:border-slate-700 space-y-2">
        <Button
          onClick={onTrialBooking}
          className="w-full bg-orange-500 hover:bg-orange-600 text-white"
        >
          <BookOpen className="w-4 h-4" />
          จองทดลองเรียน
        </Button>
        <Button
          onClick={onEnrollment}
          className="w-full bg-blue-500 hover:bg-blue-600 text-white"
        >
          <GraduationCap className="w-4 h-4" />
          ลงทะเบียน
        </Button>
      </div>

      {/* Linked records */}
      <PanelSection icon={LinkIcon} title="ข้อมูลที่เชื่อมโยง" className="border-b-0">
        <div className="space-y-2">
          {conversation.trialBookingId && (
            <div className="flex items-center gap-2 text-base text-blue-600 dark:text-blue-400">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>การจองทดลองเรียน: {conversation.trialBookingId.slice(0, 8)}...</span>
            </div>
          )}
          {conversation.enrollmentId && (
            <div className="flex items-center gap-2 text-base text-green-600 dark:text-green-400">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>การลงทะเบียน: {conversation.enrollmentId.slice(0, 8)}...</span>
            </div>
          )}
          {!conversation.trialBookingId && !conversation.enrollmentId && (
            <PanelEmpty>ยังไม่มีข้อมูลที่เชื่อมโยง</PanelEmpty>
          )}
        </div>
      </PanelSection>
    </div>
  );
}
