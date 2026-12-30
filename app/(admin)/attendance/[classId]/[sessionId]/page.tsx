'use client';

import { useRouter, useParams } from 'next/navigation';
import { ClipboardCheck } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { AttendanceChecker } from '@/components/attendance/attendance-checker';

export default function AttendanceCheckPage() {
  const router = useRouter();
  const params = useParams();
  const classId = params.classId as string;
  const sessionId = params.sessionId as string;

  const back = () => router.push(`/attendance/${classId}`);

  return (
    <div className="app-page lg:space-y-4">
      <PageHeader title="เช็คชื่อ" icon={ClipboardCheck} backHref={`/attendance/${classId}`} className="mb-0 hidden lg:flex" />
      <AttendanceChecker
        classId={classId}
        scheduleId={sessionId}
        onSaved={back}
        onCancel={back}
      />
    </div>
  );
}
