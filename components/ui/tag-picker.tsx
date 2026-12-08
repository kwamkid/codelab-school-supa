'use client';

// components/ui/tag-picker.tsx
// "+" → popover: type a new tag (focused at once, Enter = add) or tap a suggestion.
// Stays open so several tags can be added in a row.

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip } from '@/components/ui/tooltip';

export function TagPicker({
  suggestions = [],
  onAdd,
  label = 'เพิ่มแท็ก',
  placeholder = 'พิมพ์แท็กใหม่...',
}: {
  suggestions?: string[];
  onAdd: (tag: string) => void;
  label?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const add = (t: string) => {
    const tag = t.trim();
    if (!tag) return;
    onAdd(tag);
    setText('');
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setText(''); }}>
      <Tooltip label={label}>
        <PopoverTrigger asChild>
          <Button size="icon" variant="ghost" aria-label={label} className="text-blue-600">
            <Plus className="w-5 h-5" />
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-80 space-y-3">
        <p className="text-base font-semibold">{label}</p>
        <div className="flex gap-2">
          <Input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text); } }}
            placeholder={placeholder}
          />
          <Button onClick={() => add(text)} disabled={!text.trim()}>เพิ่ม</Button>
        </div>
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => add(t)}
                className="press-flat pill border border-dashed border-gray-300 text-gray-600 hover:border-solid hover:bg-gray-50 dark:border-slate-600 dark:text-gray-300 dark:hover:bg-slate-700"
              >
                + {t}
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
