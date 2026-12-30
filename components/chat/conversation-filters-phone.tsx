'use client';

// components/chat/conversation-filters-phone.tsx — top of the chat list in the phone app look (below lg):
// search + filter button (badge = how many sheet filters are on) · the everyday filters as chips ·
// everything else in a sheet. Same state as the desktop icon row (conversation-filters.tsx).

import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { CountBadge } from '@kwamkid/ui/motion';
import { Branch } from '@/types/models';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormSelect } from '@/components/ui/form-select';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/ui/search-input';
import { ToggleChips } from '@/components/ui/toggle-chips';
import { FUNNEL_FILTER_OPTIONS } from '@/lib/chat/funnel';
import { DEFAULT_FILTERS, type ChatFilters } from './conversation-filters';

const ALL = 'all';
const LINK_OPTIONS = [
  { value: 'linked', label: 'ลูกค้า', hint: 'ผูกผู้ปกครองแล้ว' },
  { value: 'unlinked', label: 'ใหม่', hint: 'ยังไม่ผูก' },
];

/** single choice on ToggleChips: tap another = switch, tap the same = off */
const pickOne = (values: string[], current: string | null) => values.find((v) => v !== current) ?? null;

interface ConversationFiltersPhoneProps {
  search: string;
  onSearchChange: (value: string) => void;
  filters: ChatFilters;
  onFiltersChange: (filters: ChatFilters) => void;
  branches: Branch[];
  availableTags: string[];
  campaigns: { name: string; chats: number }[];
}

export function ConversationFiltersPhone({
  search, onSearchChange, filters, onFiltersChange, branches, availableTags, campaigns,
}: ConversationFiltersPhoneProps) {
  const [open, setOpen] = useState(false);
  const update = (partial: Partial<ChatFilters>) => onFiltersChange({ ...filters, ...partial });
  const clearAll = () => onFiltersChange(DEFAULT_FILTERS);

  const sheetCount =
    (filters.linkStatus !== 'all' ? 1 : 0) +
    (filters.funnelStage ? 1 : 0) +
    (filters.adCampaign ? 1 : 0) +
    (filters.branchId ? 1 : 0) +
    filters.tags.length;
  const nothingOn = sheetCount === 0 && filters.platform === 'all' && !filters.unreadOnly && !filters.pendingOnly;

  const togglePlatform = (platform: ChatFilters['platform']) =>
    update({ platform: filters.platform === platform ? 'all' : platform });

  const chips = [
    { label: 'ทั้งหมด', on: nothingOn, tap: clearAll },
    { label: 'ยังไม่อ่าน', on: filters.unreadOnly, tap: () => update({ unreadOnly: !filters.unreadOnly }) },
    { label: 'รอผู้ปกครองตอบ', on: filters.pendingOnly, tap: () => update({ pendingOnly: !filters.pendingOnly }) },
    { label: 'LINE', on: filters.platform === 'line', tap: () => togglePlatform('line') },
    { label: 'Facebook / IG', on: filters.platform === 'facebook_instagram', tap: () => togglePlatform('facebook_instagram') },
  ];

  return (
    <div className="chat-list-head">
      <div className="flex items-center gap-2 px-4">
        <SearchInput value={search} onChange={onSearchChange} placeholder="ค้นหาแชท เบอร์ หรือแท็ก" className="app-search min-w-0 flex-1" />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={sheetCount > 0 ? `ตัวกรอง ใช้อยู่ ${sheetCount} อย่าง` : 'ตัวกรอง'}
          data-active={sheetCount > 0}
          className="chat-filter-btn m-pressable"
        >
          <SlidersHorizontal />
          <CountBadge count={sheetCount} className="chat-filter-count" />
        </button>
      </div>

      <div className="app-chips app-chips-flush">
        {chips.map((c) => (
          <button key={c.label} type="button" onClick={c.tap} aria-pressed={c.on} className="app-chip m-pressable">
            {c.label}
          </button>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col">
          <DialogHeader>
            <DialogTitle>ตัวกรองแชท</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto">
            <div className="space-y-2">
              <Label className="text-base">ประเภทลูกค้า</Label>
              <ToggleChips
                options={LINK_OPTIONS}
                values={filters.linkStatus === 'all' ? [] : [filters.linkStatus]}
                onChange={(v) => update({ linkStatus: (pickOne(v, filters.linkStatus) ?? 'all') as ChatFilters['linkStatus'] })}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-base">ขั้นในกรวยขาย</Label>
              <FormSelect
                value={filters.funnelStage ?? ALL}
                onValueChange={(v) => update({ funnelStage: v === ALL ? null : v })}
                options={[{ value: ALL, label: 'ทุกขั้น' }, ...FUNNEL_FILTER_OPTIONS]}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-base">มาจากแอด</Label>
              <FormSelect
                value={filters.adCampaign ?? ALL}
                onValueChange={(v) => update({ adCampaign: v === ALL ? null : v })}
                options={[{ value: ALL, label: 'ทุกแหล่ง' }, ...campaigns.map((c) => ({ value: c.name, label: c.name, hint: `${c.chats}` }))]}
                searchPlaceholder="ค้นหาแคมเปญ..."
              />
            </div>
            {branches.length > 0 && (
              <div className="space-y-2">
                <Label className="text-base">สาขา</Label>
                <ToggleChips
                  options={branches.map((b) => ({ value: b.id, label: b.name }))}
                  values={filters.branchId ? [filters.branchId] : []}
                  onChange={(v) => update({ branchId: pickOne(v, filters.branchId) })}
                />
              </div>
            )}
            {availableTags.length > 0 && (
              <div className="space-y-2">
                <Label className="text-base">แท็ก</Label>
                <ToggleChips
                  options={availableTags.map((t) => ({ value: t, label: t }))}
                  values={filters.tags}
                  onChange={(tags) => update({ tags })}
                />
              </div>
            )}
          </div>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" onClick={clearAll} disabled={nothingOn} className="flex-1">ล้างตัวกรอง</Button>
            <Button onClick={() => setOpen(false)} className="flex-1">ดูแชท</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
