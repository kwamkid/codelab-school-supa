'use client';

// components/ui/option-popover.tsx
// Single-choice filter squeezed into an icon: icon button (tooltip = label + current choice)
// → popover list of options. Value '' / null = "all" (the allLabel row). Tinted when a value is set.
// Search box appears (focused) when there are more than `searchThreshold` options.

import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip } from '@/components/ui/tooltip';

export interface OptionPopoverOption {
  value: string;
  label: string;
  /** grey text at the end of the row (counts …) */
  hint?: string;
}

export function OptionPopover({
  icon,
  label,
  value,
  options,
  onChange,
  allLabel = 'ทั้งหมด',
  searchPlaceholder = 'ค้นหา...',
  searchThreshold = 7,
  activeClass = 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  emptyText = 'ไม่มีตัวเลือก',
}: {
  icon: React.ReactNode;
  /** popover title + tooltip */
  label: string;
  value: string | null;
  options: OptionPopoverOption[];
  onChange: (value: string | null) => void;
  allLabel?: string;
  searchPlaceholder?: string;
  searchThreshold?: number;
  activeClass?: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const current = value ? options.find((o) => o.value === value) : undefined;
  const searchable = options.length > searchThreshold;

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    return options.filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(s));
  }, [options, q]);

  const pick = (v: string | null) => {
    onChange(v);
    setOpen(false);
  };

  const row = (v: string | null, text: string, hint?: string) => {
    const selected = (value || null) === v;
    return (
      <button
        key={v ?? '__all__'}
        type="button"
        onClick={() => pick(v)}
        className={cn(
          'press-flat flex w-full items-center gap-2 rounded-md px-2 h-11 text-left text-base hover:bg-gray-50 dark:hover:bg-slate-700',
          selected && 'font-semibold'
        )}
      >
        <Check className={cn('w-4 h-4 shrink-0 text-blue-600', !selected && 'invisible')} />
        <span className="flex-1 truncate">{text}</span>
        {hint && <span className="shrink-0 text-sm text-gray-400">{hint}</span>}
      </button>
    );
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(''); }}>
      <Tooltip label={current ? `${label}: ${current.label}` : label}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className={cn(
              'p-1.5 rounded-full transition-colors shrink-0',
              current
                ? activeClass
                : 'text-gray-400 hover:bg-gray-100 dark:text-gray-500 dark:hover:bg-slate-700'
            )}
          >
            {icon}
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="start" className="w-72 p-2">
        <p className="px-2 pt-1 pb-2 text-base font-semibold">{label}</p>
        {searchable && (
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            className="mb-1"
          />
        )}
        <div className="max-h-80 overflow-y-auto">
          {!q && row(null, allLabel)}
          {shown.map((o) => row(o.value, o.label, o.hint))}
          {shown.length === 0 && <p className="px-2 py-3 text-base text-gray-400">{q ? 'ไม่พบ' : emptyText}</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
