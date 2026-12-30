'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Class } from '@/types/models';
import { getClass } from '@/lib/services/classes';
import ClassForm from '@/components/classes/class-form';
import Link from 'next/link';
import { SectionLoading } from '@/components/ui/loading';
import { PageHeader } from '@/components/ui/page-header';

export default function EditClassPage() {
  const params = useParams();
  const [classData, setClassData] = useState<Class | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (params.id) {
      loadClass(params.id as string);
    }
  }, [params.id]);

  const loadClass = async (id: string) => {
    try {
      const data = await getClass(id);
      setClassData(data);
    } catch (error) {
      console.error('Error loading class:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!classData) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลคลาส</p>
        <Link href="/classes" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการคลาส
        </Link>
      </div>
    );
  }

  return (
    <div className="app-page">
      <PageHeader backHref="/classes" title="แก้ไขข้อมูลคลาส" description={<>แก้ไขข้อมูล {classData.name}</>} />

      <ClassForm classData={classData} isEdit />
    </div>
  );
}