'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { PermissionGuard } from '@/components/auth/permission-guard';
import { RowActions, RowAction } from '@/components/ui/row-actions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  Ban,
  MoreHorizontal,
  Phone,
  PhoneCall,
  Trash2,
  CalendarCheck,
  ClipboardCheck,
  GraduationCap,
  UserCheck,
} from 'lucide-react';
import { TrialBooking } from '@/types/models';

interface BookingActionButtonsProps {
  booking: TrialBooking;
  onContact: (booking: TrialBooking) => void;
  onSchedule?: (booking: TrialBooking) => void;
  onMarkAttended?: (booking: TrialBooking) => void;
  onCancel: (booking: TrialBooking) => void;
  onDelete: (booking: TrialBooking) => void;
  /** rendered right after the primary icon (e.g. the contact-history icon) */
  leading?: React.ReactNode;
  /** completed booking whose family already enrolled → primary becomes "confirm enrolled" */
  onConfirmEnrolled?: (booking: TrialBooking) => void;
}

const CONFIRM_ENROLLED = { label: 'ยืนยันว่าลงคอร์สแล้ว', short: 'ยืนยันสมัคร', icon: UserCheck, color: 'bg-emerald-500 hover:bg-emerald-600 text-white', tone: 'aqua' };

// Primary action = next status color + label (only for actionable statuses)
const primaryActions: Record<string, {
  label: string;
  /** label on the phone card, when `label` is too long for half a card */
  short?: string;
  icon: React.ElementType;
  color: string;
  /** phone card: `.tone-btn` colour */
  tone: string;
  navigateTo?: boolean;
}> = {
  new:       { label: 'ติดต่อ',      icon: PhoneCall,      color: 'bg-yellow-500 hover:bg-yellow-600 text-white', tone: 'yellow' },
  contacted: { label: 'นัดหมาย',     icon: CalendarCheck,  color: 'bg-purple-500 hover:bg-purple-600 text-white', tone: 'violet', navigateTo: true },
  scheduled: { label: 'เรียนแล้ว',   icon: ClipboardCheck, color: 'bg-green-500 hover:bg-green-600 text-white', tone: 'blue', navigateTo: true },
  completed: { label: 'ลงทะเบียน',   icon: GraduationCap,  color: 'bg-emerald-500 hover:bg-emerald-600 text-white', tone: 'aqua', navigateTo: true },
};

const canCancelBooking = (b: TrialBooking) => b.status === 'new' || b.status === 'contacted' || b.status === 'scheduled';
const canDeleteBooking = (b: TrialBooking) => b.status === 'new' || b.status === 'cancelled';

type PrimaryHandlers = Pick<BookingActionButtonsProps, 'booking' | 'onContact' | 'onSchedule' | 'onMarkAttended' | 'onConfirmEnrolled'>;

/** The booking's next step: `click` (opens a dialog, admins only) or `href`; null = nothing left to do. */
function nextStep({ booking, onContact, onSchedule, onMarkAttended, onConfirmEnrolled }: PrimaryHandlers) {
  const confirmEnrolled = booking.status === 'completed' && !!onConfirmEnrolled;
  const primary = confirmEnrolled ? CONFIRM_ENROLLED : primaryActions[booking.status];
  if (!primary) return null;
  const click = confirmEnrolled ? () => onConfirmEnrolled!(booking)
    : booking.status === 'new' ? () => onContact(booking)
    : booking.status === 'contacted' && onSchedule ? () => onSchedule(booking)
    : booking.status === 'scheduled' && onMarkAttended ? () => onMarkAttended(booking)
    : null;
  const href = booking.status === 'completed'
    ? `/enrollments/new?from=trial&bookingId=${booking.id}`
    : `/trial/${booking.id}`;
  return { primary, click, href };
}

/** Phone card: โทร + next step side by side, `trailing` = the contact-history button. */
export function BookingCardActions({ trailing, ...handlers }: PrimaryHandlers & { trailing?: React.ReactNode }) {
  const { booking } = handlers;
  const step = nextStep(handlers);
  const face = step && <><step.primary.icon />{step.primary.short ?? step.primary.label}</>;
  return (
    <div className="trial-card-actions">
      {booking.parentPhone && (
        <a href={`tel:${booking.parentPhone}`} className="tone-btn trial-act m-pressable" data-tone="green"><Phone />โทร</a>
      )}
      {step && (step.click ? (
        <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
          <button type="button" onClick={step.click} className="tone-btn trial-act m-pressable" data-tone={step.primary.tone}>{face}</button>
        </PermissionGuard>
      ) : (
        <Link href={step.href} className="tone-btn trial-act m-pressable" data-tone={step.primary.tone}>{face}</Link>
      ))}
      {trailing}
    </div>
  );
}

/** Phone card: cancel / delete behind "…" */
export function BookingMoreMenu({ booking, onCancel, onDelete }: Pick<BookingActionButtonsProps, 'booking' | 'onCancel' | 'onDelete'>) {
  const canCancel = canCancelBooking(booking);
  const canDelete = canDeleteBooking(booking);
  if (!canCancel && !canDelete) return null;
  return (
    <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="ตัวเลือกเพิ่มเติม" className="trial-more"><MoreHorizontal className="size-5" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canCancel && (
            <DropdownMenuItem className="min-h-11 text-base" onSelect={() => onCancel(booking)}>
              <Ban className="mr-2 size-5 text-amber-600" />ยกเลิกการจอง
            </DropdownMenuItem>
          )}
          {canDelete && (
            <DropdownMenuItem className="min-h-11 text-base text-red-600 focus:text-red-600" onSelect={() => onDelete(booking)}>
              <Trash2 className="mr-2 size-5" />ลบรายการ
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </PermissionGuard>
  );
}

export function BookingActionButtons({
  booking,
  onContact,
  onSchedule,
  onMarkAttended,
  onCancel,
  onDelete,
  leading,
  onConfirmEnrolled,
}: BookingActionButtonsProps) {
  const step = nextStep({ booking, onContact, onSchedule, onMarkAttended, onConfirmEnrolled });
  const canCancel = canCancelBooking(booking);
  const canDelete = canDeleteBooking(booking);

  return (
    <div onClick={(e) => e.stopPropagation()}>
    <RowActions>
      {/* Primary action = the one focused icon (filled, next-status colour); the rest stay quiet */}
      {step && (() => {
        const { primary, click, href } = step;
        const icon = <primary.icon className="h-5 w-5" />;
        const cls = `size-11 ${primary.color}`;
        if (click) {
          return (
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <Tooltip label={primary.label}>
                <Button size="icon" aria-label={primary.label} className={cls} onClick={click}>{icon}</Button>
              </Tooltip>
            </PermissionGuard>
          );
        }
        return (
          <Tooltip label={primary.label}>
            <Button size="icon" aria-label={primary.label} className={cls} asChild>
              <Link href={href}>{icon}</Link>
            </Button>
          </Tooltip>
        );
      })()}

      {leading}

      <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
        {canCancel && (
          <RowAction kind="cancel" label="ยกเลิกการจอง" onClick={() => onCancel(booking)} />
        )}
      </PermissionGuard>

      <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
        {canDelete && (
          <RowAction kind="delete" label="ลบรายการ" onClick={() => onDelete(booking)} />
        )}
      </PermissionGuard>
    </RowActions>
    </div>
  );
}
