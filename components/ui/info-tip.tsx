'use client';

// components/ui/info-tip.tsx
// "How is this counted?" — a small ⓘ icon whose tooltip holds the explanation, so a page does not
// carry long grey paragraphs (owner 8 Dec 2026). `\n` in `text` = new line (Tooltip handles it).

import { Info } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function InfoTip({ text, label = 'วิธีนับ', className }: { text: string; label?: string; className?: string }) {
  return (
    <Tooltip label={text} side="bottom" box="inline-flex">
      <button
        type="button"
        aria-label={label}
        className={cn('inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground', className)}
      >
        <Info className="size-5" />
      </button>
    </Tooltip>
  );
}
