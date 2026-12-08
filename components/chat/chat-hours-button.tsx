'use client';

// components/chat/chat-hours-button.tsx
// Chat team working hours, shown + edited in place on /reports/chat-admins.
// Button "08:30–21:00 · ทุกวัน" → popover (time range + day toggles) → PUT /api/admin/chat/hours.
// Reply time in the report counts only inside these hours (SQL chat_business_seconds).

import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TimeRangePicker } from '@/components/ui/time-range-picker';
import { Tooltip } from '@/components/ui/tooltip';
import { authFetch } from '@/lib/auth-fetch';
import { cn } from '@/lib/utils';

export interface ChatHours { open: string; close: string; days: number[] }

// dow 0 = Sunday (Postgres extract(dow)); shown Monday first
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export function chatHoursLabel(h: ChatHours | null | undefined): string {
  if (!h) return 'นับตามนาฬิกาจริง';
  const closed = DAY_ORDER.filter((d) => !h.days.includes(d));
  const days = closed.length === 0 ? 'ทุกวัน' : `ปิด ${closed.map((d) => DAY_SHORT[d]).join(' ')}`;
  return `${h.open}–${h.close} · ${days}`;
}

export function ChatHoursButton({ value, onSaved }: { value: ChatHours | null; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ChatHours>(value ?? { open: '08:30', close: '21:00', days: DAY_ORDER });
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  useEffect(() => { if (open && value) setDraft(value); }, [open, value]);

  const toggleDay = (d: number) =>
    setDraft((p) => ({ ...p, days: p.days.includes(d) ? p.days.filter((x) => x !== d) : [...p.days, d] }));

  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const res = await authFetch('/api/admin/chat/hours', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');
      toast.success('บันทึกเวลาทำการแล้ว');
      setOpen(false);
      onSaved();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip label="เวลาตอบนับเฉพาะเวลาทำการ — ลูกค้าทักนอกเวลา เริ่มนับตอนเปิด · กดเพื่อแก้">
        <PopoverTrigger asChild>
          <Button variant="outline">
            <Clock className="size-4 mr-2" />
            <span className="num">{chatHoursLabel(value)}</span>
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="start" className="w-[360px] space-y-4">
        <div>
          <p className="text-base font-semibold">เวลาทำการของทีมแชท</p>
          <p className="text-sm text-muted-foreground">นับเวลาตอบเฉพาะช่วงนี้</p>
        </div>
        <TimeRangePicker
          startTime={draft.open}
          endTime={draft.close}
          onStartTimeChange={(v) => setDraft((p) => ({ ...p, open: v }))}
          onEndTimeChange={(v) => setDraft((p) => ({ ...p, close: v }))}
        />
        <div className="flex gap-1">
          {DAY_ORDER.map((d) => (
            <Button
              key={d}
              type="button"
              variant={draft.days.includes(d) ? 'default' : 'outline'}
              className={cn('size-11 px-0')}
              onClick={() => toggleDay(d)}
            >
              {DAY_SHORT[d]}
            </Button>
          ))}
        </div>
        <Button className="w-full" onClick={save} disabled={saving || !draft.days.length}>
          {saving ? 'กำลังบันทึก...' : 'บันทึก'}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
