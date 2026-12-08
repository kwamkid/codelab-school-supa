'use client';

// "รอคำตอบจากผู้ปกครอง" — what we asked a parent and are still waiting on.
// PendingItemsCard = right panel (add · tick · cancel · history)
// PendingStrip     = amber bar above the composer so nobody opens the room blind
// An open item shows "ผู้ปกครองตอบแล้ว" once an inbound message arrived after it
// was created — the admin reads it and ticks (never auto-closed: a reply ≠ the answer).

import { useMemo, useState } from 'react';
import { Check, Hourglass, History, MessageCircleReply, Plus, RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { PanelSection, PanelEmpty } from '@/components/ui/panel-section';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { bangkokToday, thaiDateLabel } from '@/lib/format';
import type { ChatMessage, ChatPendingItem } from '@/types/models';

/** Things admins wait on most — one tap to add */
export const PENDING_PRESETS = [
  'ยืนยันวันทดลองเรียน',
  'เลือกวัน/รอบเรียน',
  'ข้อมูลนักเรียน (ชื่อ อายุ โรงเรียน)',
  'ส่งสลิปโอนเงิน',
  'ตัดสินใจลงคอร์ส',
];

export type AddPendingFn = (topic: string, opts?: { dueDate?: string; sourceMessageId?: string }) => Promise<void>;
export type SetPendingStatusFn = (id: string, status: 'open' | 'done' | 'cancelled', note?: string) => Promise<void>;

function ago(d: Date): string {
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'เมื่อกี้';
  if (mins < 60) return `${mins} นาทีที่แล้ว`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ชม.ที่แล้ว`;
  return `${Math.floor(hrs / 24)} วันที่แล้ว`;
}

/** Inbound messages that came in after the item was created */
export function repliesAfter(item: ChatPendingItem, messages: ChatMessage[]): number {
  const t = item.createdAt.getTime();
  return messages.filter(m => m.direction === 'inbound' && m.createdAt.getTime() > t).length;
}

function isOverdue(item: ChatPendingItem): boolean {
  return !!item.dueDate && item.status === 'open' && item.dueDate < bangkokToday();
}

function OpenItemRow({
  item, messages, onSetStatus, compact = false,
}: {
  item: ChatPendingItem;
  messages: ChatMessage[];
  onSetStatus: SetPendingStatusFn;
  compact?: boolean;
}) {
  const replied = repliesAfter(item, messages);
  const overdue = isOverdue(item);
  // page shows the change at once and undoes it if the save fails (lib/optimistic.ts)
  const run = (status: 'done' | 'cancelled') => { onSetStatus(item.id, status); };

  return (
    <div className={cn('flex items-start gap-2', !compact && 'rounded-lg bg-amber-50 dark:bg-amber-900/20 px-3 py-2')}>
      <Tooltip label="ได้คำตอบแล้ว (ติ๊กปิด)">
        <Button
          size="icon"
          variant="outline"
          onClick={() => run('done')}
          className={cn('shrink-0 rounded-full bg-white dark:bg-slate-800', compact ? 'size-9' : '')}
          aria-label="ได้คำตอบแล้ว"
        >
          <Check className="w-4 h-4 text-green-600" />
        </Button>
      </Tooltip>
      <div className="min-w-0 flex-1">
        <p className="text-base text-gray-900 dark:text-white break-words">{item.topic}</p>
        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-sm text-gray-500 dark:text-gray-400">
          <span>ถาม{item.createdByName ? `โดย ${item.createdByName} ` : ''}{ago(item.createdAt)}</span>
          {item.dueDate && (
            <Pill tone={overdue ? 'red' : 'gray'}>{overdue ? 'เลยกำหนด ' : 'ภายใน '}{thaiDateLabel(item.dueDate)}</Pill>
          )}
          {replied > 0 && (
            <Pill tone="green"><MessageCircleReply className="w-3.5 h-3.5" /> ผู้ปกครองตอบแล้ว {replied} ข้อความ — ตรวจแล้วติ๊ก</Pill>
          )}
        </div>
      </div>
      {!compact && (
        <Tooltip label="ยกเลิก (ไม่ต้องรอแล้ว)">
          <Button size="icon" variant="ghost" onClick={() => run('cancelled')} className="shrink-0 text-gray-400 hover:text-red-500" aria-label="ยกเลิก">
            <X className="w-4 h-4" />
          </Button>
        </Tooltip>
      )}
    </div>
  );
}

export function PendingItemsCard({
  items, messages, onAdd, onSetStatus,
}: {
  items: ChatPendingItem[];
  messages: ChatMessage[];
  onAdd: AddPendingFn;
  onSetStatus: SetPendingStatusFn;
}) {
  const [adding, setAdding] = useState(false);
  const [topic, setTopic] = useState('');
  const [dueDate, setDueDate] = useState<string | undefined>();
  const [showHistory, setShowHistory] = useState(false);

  const open = useMemo(() => items.filter(i => i.status === 'open').sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()), [items]);
  const closed = useMemo(() => items.filter(i => i.status !== 'open'), [items]);

  const submit = async (text: string) => {
    const t = text.trim();
    if (!t) return;
    // close the form at once — the item is already in the list (removed again if the save fails)
    onAdd(t, { dueDate });
    setTopic('');
    setDueDate(undefined);
    setAdding(false);
  };

  return (
    <PanelSection
      icon={Hourglass}
      iconClassName="text-amber-500"
      title="รอคำตอบจากผู้ปกครอง"
      badge={open.length > 0 && <Pill tone="amber">{open.length}</Pill>}
      action={
        <Tooltip label="เพิ่มเรื่องที่รอคำตอบ">
          <Button size="icon" variant="ghost" onClick={() => setAdding(v => !v)} aria-label="เพิ่ม" className="text-blue-600">
            <Plus className="w-5 h-5" />
          </Button>
        </Tooltip>
      }
    >

      {adding && (
        <div className="mb-3 space-y-2">
          <Input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit(topic); }}
            placeholder="รอคำตอบเรื่องอะไร เช่น ยืนยันวันเสาร์นี้"
            autoFocus
          />
          <div className="flex flex-wrap gap-1.5">
            {PENDING_PRESETS.map(p => (
              <button
                key={p}
                type="button"
                onClick={() => submit(p)}
                className="pill border border-dashed border-gray-300 text-gray-600 hover:border-solid hover:border-amber-400 hover:text-amber-700 dark:border-slate-600 dark:text-gray-300"
              >
                + {p}
              </button>
            ))}
          </div>
          <div className="flex gap-2 items-center">
            <div className="flex-1 min-w-0">
              <DateRangePicker mode="single" value={dueDate} onChange={setDueDate} placeholder="ต้องได้คำตอบภายใน (ไม่ใส่ก็ได้)" />
            </div>
            <Button onClick={() => submit(topic)} disabled={!topic.trim()}>เพิ่ม</Button>
          </div>
        </div>
      )}

      {open.length === 0 && !adding ? (
        <PanelEmpty>ไม่มีเรื่องค้าง — กด + หรือชี้ที่ข้อความที่เราถามแล้วกด &quot;รอคำตอบ&quot;</PanelEmpty>
      ) : (
        <div className="space-y-2">
          {open.map(item => (
            <OpenItemRow key={item.id} item={item} messages={messages} onSetStatus={onSetStatus} />
          ))}
        </div>
      )}

      {closed.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowHistory(v => !v)}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400"
          >
            <History className="w-4 h-4" />
            {showHistory ? 'ซ่อนประวัติ' : `ประวัติ (${closed.length})`}
          </button>
          {showHistory && (
            <div className="mt-2 space-y-2">
              {closed.map(item => (
                <div key={item.id} className="flex items-start gap-2 text-sm">
                  {item.status === 'done'
                    ? <Check className="w-4 h-4 mt-0.5 text-green-600 shrink-0" />
                    : <X className="w-4 h-4 mt-0.5 text-gray-400 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-base break-words', item.status === 'cancelled' ? 'text-gray-400 line-through' : 'text-gray-700 dark:text-gray-200')}>
                      {item.topic}
                    </p>
                    <p className="text-gray-400">
                      ถาม {thaiDateLabel(item.createdAt.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' }))}
                      {item.closedAt && ` · ${item.status === 'done' ? 'ได้คำตอบ' : 'ยกเลิก'} ${ago(item.closedAt)}`}
                      {item.closedByName && ` โดย ${item.closedByName}`}
                    </p>
                  </div>
                  <Tooltip label="เปิดกลับมารอใหม่">
                    <Button size="icon" variant="ghost" onClick={() => onSetStatus(item.id, 'open')} className="shrink-0 text-gray-400" aria-label="เปิดใหม่">
                      <RotateCcw className="w-4 h-4" />
                    </Button>
                  </Tooltip>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </PanelSection>
  );
}

/** Amber bar above the composer: open items of this room, tick right there */
export function PendingStrip({
  items, messages, onSetStatus,
}: {
  items: ChatPendingItem[];
  messages: ChatMessage[];
  onSetStatus: SetPendingStatusFn;
}) {
  const [expanded, setExpanded] = useState(false);
  const open = items.filter(i => i.status === 'open').sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  if (open.length === 0) return null;
  const shown = expanded ? open : open.slice(0, 1);

  return (
    <div className="border-t border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 md:px-4 space-y-1.5">
      <div className="flex items-center gap-1.5 text-sm font-medium text-amber-800 dark:text-amber-300">
        <Hourglass className="w-4 h-4" />
        รอคำตอบจากผู้ปกครอง {open.length} เรื่อง
        {open.length > 1 && (
          <button type="button" onClick={() => setExpanded(v => !v)} className="ml-auto text-amber-700 hover:underline">
            {expanded ? 'ย่อ' : `ดูทั้งหมด`}
          </button>
        )}
      </div>
      {shown.map(item => (
        <OpenItemRow key={item.id} item={item} messages={messages} onSetStatus={onSetStatus} compact />
      ))}
    </div>
  );
}
