'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Enrollment } from '@/types/models';
import { getEnrollment } from '@/lib/services/enrollments';
import EnrollmentEditForm from '@/components/enrollments/enrollment-edit-form';
import Link from 'next/link';
import { toast } from 'sonner';
import { SectionLoading } from '@/components/ui/loading';
import { useBranch } from '@/contexts/BranchContext';
import { PageHeader } from '@/components/ui/page-header';

export default function EditEnrollmentPage() {
  const params = useParams();
  const router = useRouter();
  const enrollmentId = params.id as string;
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [loading, setLoading] = useState(true);
  const { canViewBranch } = useBranch();

  useEffect(() => {
    if (enrollmentId) {
      loadEnrollment();
    }
  }, [enrollmentId]);

  const loadEnrollment = async () => {
    try {
      const data = await getEnrollment(enrollmentId);
      if (!data) {
        toast.error('ไม่พบข้อมูลการลงทะเบียน');
        router.push('/enrollments');
        return;
      }
      
      // Check if user can view this enrollment's branch
      if (!canViewBranch(data.branchId)) {
        toast.error('คุณไม่มีสิทธิ์แก้ไขการลงทะเบียนนี้');
        router.push('/enrollments');
        return;
      }
      
      setEnrollment(data);
    } catch (error) {
      console.error('Error loading enrollment:', error);
      toast.error('ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <SectionLoading text="กำลังโหลดข้อมูล..." />;
  }

  if (!enrollment) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">ไม่พบข้อมูลการลงทะเบียน</p>
        <Link href="/enrollments" className="text-red-500 hover:text-red-600 mt-4 inline-block">
          กลับไปหน้ารายการลงทะเบียน
        </Link>
      </div>
    );
  }

  return (
    <div className="enroll-page app-page">
      <PageHeader backHref="/enrollments" title="แก้ไขข้อมูลการลงทะเบียน" description="แก้ไขข้อมูลการลงทะเบียนและการชำระเงิน" />

      <EnrollmentEditForm enrollment={enrollment} />
    </div>
  );
}