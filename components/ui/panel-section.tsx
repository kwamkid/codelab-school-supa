// components/ui/panel-section.tsx
// One block of a side panel (chat info panel …): icon + title row (+ badge, + action on the right)
// then content. Title is text-base semibold so panels read at the same size as pages.

import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PanelSection({
  icon: Icon,
  iconClassName,
  title,
  badge,
  action,
  children,
  className,
}: {
  icon: LucideIcon;
  iconClassName?: string;
  title: React.ReactNode;
  /** small pill next to the title (count, stage …) */
  badge?: React.ReactNode;
  /** right side of the title row (add button, popover trigger …) */
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('px-6 py-4 border-b dark:border-slate-700', className)}>
      <div className="flex items-center justify-between gap-2 mb-3 min-h-9">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={cn('w-5 h-5 shrink-0 text-gray-500 dark:text-gray-400', iconClassName)} />
          <h4 className="text-base font-semibold text-gray-800 dark:text-gray-100 truncate">{title}</h4>
          {badge}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** grey "nothing here yet" line inside a panel section */
export function PanelEmpty({ children }: { children: React.ReactNode }) {
  return <p className="text-base text-gray-400 dark:text-gray-500">{children}</p>;
}
