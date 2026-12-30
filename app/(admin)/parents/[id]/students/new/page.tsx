'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import StudentForm from '@/components/students/student-form';
import { SectionLoading } from '@/components/ui/loading';
import { PageHeader } from '@/components/ui/page-header';

function NewStudentContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const parentId = params.id as string;
  // Where we came from (list vs detail). Falls back to the parent detail page.
  const returnTo = searchParams.get('returnTo') || `/parents/${parentId}`;

  return (
    <div className="app-page">
      <PageHeader className="max-lg:mb-4" backHref={returnTo} title="เพิ่มข้อมูลนักเรียน" description="กรอกข้อมูลนักเรียนใหม่" />

      <StudentForm parentId={parentId} returnTo={returnTo} />
    </div>
  );
}

export default function NewStudentPage() {
  return (
    <Suspense fallback={<SectionLoading />}>
      <NewStudentContent />
    </Suspense>
  );
}