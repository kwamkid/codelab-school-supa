'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { SectionLoading } from '@/components/ui/loading';
import { Event } from '@/types/models';
import { getEvent } from '@/lib/services/events';
import EventForm from '@/components/events/event-form';
import { toast } from 'sonner';
import { PageHeader } from '@/components/ui/page-header';

export default function EditEventPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = params.id as string;
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadEvent();
  }, [eventId]);

  const loadEvent = async () => {
    try {
      const data = await getEvent(eventId);
      if (!data) {
        toast.error('ไม่พบข้อมูล Event');
        router.push('/events');
        return;
      }
      setEvent(data);
    } catch (error) {
      console.error('Error loading event:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!event) {
    return null;
  }

  return (
    <div>
      <PageHeader backHref={`/events/${eventId}`} title="แก้ไข Event" description={<>แก้ไขข้อมูล {event.name}</>} />

      <EventForm event={event} isEdit />
    </div>
  );
}