'use client';

// components/ui/check-list-popover.tsx
// Short fixed list (branches …): "+" / edit button → popover with one checkbox row per option.
// Ticking calls onToggle at once; the popover stays open for more changes.

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip } from '@/components/ui/tooltip';

export interface CheckListOption { value: string; label: string }

export function CheckListPopover({
  options,
  selected,
  onToggle,
  label,
}: {
  options: CheckListOption[];
  selected: string[];
  onToggle: (value: string, checked: boolean) => void;
  /** popover title + button tooltip */
  label: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip label={label}>
        <PopoverTrigger asChild>
          <Button size="icon" variant="ghost" aria-label={label} className="text-blue-600">
            <Pencil className="w-5 h-5" />
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-72 p-2">
        <p className="px-2 pt-1 pb-2 text-base font-semibold">{label}</p>
        {options.map((o) => {
          const checked = selected.includes(o.value);
          return (
            <label
              key={o.value}
              className="flex items-center gap-3 rounded-md px-2 h-11 text-base cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700"
            >
              <Checkbox checked={checked} onCheckedChange={(v) => onToggle(o.value, v === true)} className="size-5" />
              {o.label}
            </label>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
