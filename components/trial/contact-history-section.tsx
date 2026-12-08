// components/trial/contact-history-section.tsx
'use client';

// Trial detail page: contact history (shared panel, see contact-log.tsx).
// Status new → contacted happens on the first note.

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquareText className="h-5 w-5" />
          ประวัติการติดต่อ
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ContactLogPanel booking={booking} onAdded={handleAdded} />
      </CardContent>
    </Card>
  );
}
