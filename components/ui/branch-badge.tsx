// components/ui/branch-badge.tsx
'use client';

// ONE look for a branch name everywhere (owner 9 Dec 2026): a Pill in the
// branch's own colour — same order/colour family as the charts
// (BRANCH_COLORS in lib/chart-theme.ts: 1st branch blue, 2nd orange, …).
// Pass `name` when the row already has it; `branchId` alone is resolved from
// ONE cached branch list (never a request per badge).
//
// <BranchBadge branchId={row.branchId} name={row.branchName} />

import { Tooltip } from '@/components/ui/tooltip';
import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { Pill, type PillTone, type PillSize } from '@/components/ui/pill';
import { getBranches } from '@/lib/services/branches';
import type { Branch } from '@/types/models';
import { cn } from '@/lib/utils';

// Same hue order as BRANCH_COLORS ('#2563eb' blue, '#F4511E' orange, '#10b981' emerald, '#8b5cf6' violet, '#eab308' amber)
const BRANCH_TONES: PillTone[] = ['blue', 'orange', 'emerald', 'violet', 'amber'];

let branchesPromise: Promise<Branch[]> | null = null;
let branchesCache: Branch[] | null = null;

/** All branches, loaded once per page session and shared by every badge. */
export function useBranchList(): Branch[] | null {
  const [list, setList] = useState<Branch[] | null>(branchesCache);
  useEffect(() => {
    if (branchesCache) return;
    branchesPromise ??= getBranches().then((b) => (branchesCache = b)).catch(() => {
      branchesPromise = null;
      return [];
    });
    let active = true;
    branchesPromise.then((b) => { if (active) setList(b); });
    return () => { active = false };
  }, []);
  return list;
}

export function BranchBadge({
  branchId,
  name,
  size = 'md',
  showIcon = true,
  className,
}: {
  branchId?: string | null;
  /** branch name if already known (skips the lookup for the label) */
  name?: string | null;
  size?: PillSize;
  showIcon?: boolean;
  className?: string;
}) {
  const list = useBranchList();
  const idx = list
    ? list.findIndex((b) => (branchId ? b.id === branchId : !!name && b.name === name))
    : -1;
  const label = name || (idx >= 0 ? list![idx].name : null);

  if (!label) {
    if (!branchId && !name) return <Pill tone="gray" size={size} className={className}>ไม่ระบุสาขา</Pill>;
    return <Pill tone="gray" size={size} className={cn('animate-pulse', className)}>…</Pill>;
  }

  const tone = idx >= 0 ? BRANCH_TONES[idx % BRANCH_TONES.length] : 'gray';
  return (
    <Tooltip label={label}>
      <Pill tone={tone} size={size} className={cn('whitespace-nowrap', className)}>
        {showIcon && <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />}
        {label}
      </Pill>
    </Tooltip>
  );
}
