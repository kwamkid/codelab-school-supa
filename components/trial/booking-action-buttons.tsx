'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { PermissionGuard } from '@/components/auth/permission-guard';
import {
  PhoneCall,
  CalendarCheck,
  ClipboardCheck,
  GraduationCap,
  XCircle,
  Trash2,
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

const CONFIRM_ENROLLED = { label: 'ยืนยันว่าลงคอร์สแล้ว', icon: UserCheck, color: 'bg-emerald-500 hover:bg-emerald-600 text-white' };

// Primary action = next status color + label (only for actionable statuses)
const primaryActions: Record<string, {
  label: string;
  icon: React.ElementType;
  color: string;
  navigateTo?: boolean;
}> = {
  new:       { label: 'ติดต่อ',      icon: PhoneCall,      color: 'bg-yellow-500 hover:bg-yellow-600 text-white' },
  contacted: { label: 'นัดหมาย',     icon: CalendarCheck,  color: 'bg-purple-500 hover:bg-purple-600 text-white', navigateTo: true },
  scheduled: { label: 'เรียนแล้ว',   icon: ClipboardCheck, color: 'bg-green-500 hover:bg-green-600 text-white',  navigateTo: true },
  completed: { label: 'ลงทะเบียน',   icon: GraduationCap,  color: 'bg-emerald-500 hover:bg-emerald-600 text-white', navigateTo: true },
};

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
  const confirmEnrolled = booking.status === 'completed' && !!onConfirmEnrolled;
  const primary = confirmEnrolled ? CONFIRM_ENROLLED : primaryActions[booking.status];

  const canCancel = booking.status === 'new' || booking.status === 'contacted' || booking.status === 'scheduled';
  const canDelete = booking.status === 'new' || booking.status === 'cancelled';

  return (
    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {/* Primary action = the one focused icon (filled, next-status colour); the rest stay quiet */}
      {primary && (() => {
        const icon = <primary.icon className="h-5 w-5" />;
        const cls = `size-11 ${primary.color}`;
        const click = confirmEnrolled ? () => onConfirmEnrolled!(booking)
          : booking.status === 'new' ? () => onContact(booking)
          : booking.status === 'contacted' && onSchedule ? () => onSchedule(booking)
          : booking.status === 'scheduled' && onMarkAttended ? () => onMarkAttended(booking)
          : null;
        if (click) {
          return (
            <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
              <Tooltip label={primary.label}>
                <Button size="icon" aria-label={primary.label} className={cls} onClick={click}>{icon}</Button>
              </Tooltip>
            </PermissionGuard>
          );
        }
        const href = booking.status === 'completed'
          ? `/enrollments/new?from=trial&bookingId=${booking.id}`
          : `/trial/${booking.id}`;
        return (
          <Tooltip label={primary.label}>
            <Button size="icon" aria-label={primary.label} className={cls} asChild>
              <Link href={href}>{icon}</Link>
            </Button>
          </Tooltip>
        );
      })()}

      {leading}

      {/* Cancel button — ghost, no border */}
      <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
        {canCancel && (
          <Tooltip label="ยกเลิกการจอง">
            <Button
              variant="ghost"
              size="icon"
              aria-label="ยกเลิกการจอง"
              onClick={() => onCancel(booking)}
              className="size-10 text-gray-300 hover:text-red-600"
            >
              <XCircle className="h-5 w-5" />
            </Button>
          </Tooltip>
        )}
      </PermissionGuard>

      {/* Delete button */}
      <PermissionGuard requiredRole={['super_admin', 'branch_admin']}>
        {canDelete && (
          <Tooltip label="ลบรายการ">
            <Button
              variant="ghost"
              size="icon"
              aria-label="ลบรายการ"
              onClick={() => onDelete(booking)}
              className="size-10 text-gray-300 hover:text-gray-600"
            >
              <Trash2 className="h-5 w-5" />
            </Button>
          </Tooltip>
        )}
      </PermissionGuard>
    </div>
  );
}
