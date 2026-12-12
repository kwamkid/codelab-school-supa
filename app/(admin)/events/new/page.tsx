'use client';

import EventForm from '@/components/events/event-form';
import { PageHeader } from '@/components/ui/page-header';

export default function NewEventPage() {
  return (
    <div>
      <PageHeader backHref="/events" title="สร้าง Event ใหม่" description="กรอกข้อมูลเพื่อสร้างงานหรือกิจกรรมใหม่" />

      <EventForm />
    </div>
  );
}