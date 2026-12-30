// components/trial/contact-history-section.tsx
'use client';

// Trial detail page: contact history (shared panel, see contact-log.tsx).
// Status new → contacted happens on the first note.

import { DetailPanel, DetailSection } from '@/components/ui/detail-panel';
import { MessageSquareText } from 'lucide-react';
import { TrialBooking } from '@/types/models';
import { updateBookingStatus } from '@/lib/services/trial-bookings';
import { ContactLogPanel } from '@/components/trial/contact-log';

interface ContactHistorySectionProps {
  booking: TrialBooking;
  onUpdate: () => void;
}

export default function ContactHistorySection({ booking, onUpdate }: ContactHistorySectionProps) {
  const handleAdded = async () => {
    if (booking.status === 'new') {
      await updateBookingStatus(booking.id, 'contacted');
      onUpdate();
    }
  };

  return (
    <DetailPanel className="trial-panel">
      {/* id: the phone foot button "จดบันทึก" jumps here */}
      <DetailSection id="trial-contact-log" title="ประวัติการติดต่อ" icon={MessageSquareText}>
        <ContactLogPanel booking={booking} onAdded={handleAdded} />
      </DetailSection>
    </DetailPanel>
  );
}
