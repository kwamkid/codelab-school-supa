'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Subject } from '@/types/models';
import { getSubject } from '@/lib/services/subjects';
import SubjectForm from '@/components/subjects/subject-form';
import Link from 'next/link';
import { SectionLoading } from '@/components/ui/loading';
import { PageHeader } from '@/components/ui/page-header';

export default function EditSubjectPage() {
  const params = useParams();
  const [subject, setSubject] = useState<Subject | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.id) {
      loadSubject(params.id as string);
    }
  }, [params.id]);

  const loadSubject = async (id: string) => {
    try {
      const data = await getSubject(id);
      setSubject(data);
    } catch (error) {
      console.error('Error loading subject:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!subject) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลวิชา</p>
        <Link href="/subjects" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการวิชา
        </Link>
      </div>
    );
  }

  return (
    <div>
      <PageHeader backHref="/subjects" title="แก้ไขข้อมูลวิชา" description={<>แก้ไขข้อมูลวิชา {subject.name}</>} />

      <SubjectForm subject={subject} isEdit />
    </div>
  );
}