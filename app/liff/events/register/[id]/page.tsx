'use client';

// Parent event registration — the form lives in components/events/event-registration-form.tsx
// (shared with the admin test page /events/[id]/test).

import { useParams } from 'next/navigation';
import { EventRegistrationForm } from '@/components/events/event-registration-form';

export default function EventRegistrationPage() {
  const params = useParams();
  return <EventRegistrationForm eventId={params.id as string} />;
}
